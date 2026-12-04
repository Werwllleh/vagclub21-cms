import type { Endpoint, PayloadRequest } from 'payload'
import { verifyToken } from '@/lib/verifyToken'

const ALLOWED_COLLECTIONS = new Set([
  'blog_posts',
  'blog_categories',
  'partner',
  'partner_category',
  'products',
  'hero_slider',
  'media',
  'media_partners',
])

const ALLOWED_GLOBALS = new Set(['meet', 'policy', 'technical_work'])

const SEARCH_FIELDS: Record<string, string[]> = {
  blog_posts: ['title', 'slug', 'excerpt'],
  blog_categories: ['title', 'slug'],
  partner: ['title', 'slug', 'address'],
  partner_category: ['title', 'slug'],
  products: ['name', 'slug'],
  hero_slider: ['title'],
  media: ['alt', 'filename'],
  media_partners: ['alt', 'filename'],
}

async function authorizeInternalAdmin(req: PayloadRequest): Promise<Response | null> {
  const authHeader = req.headers.get('authorization') || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''

  if (!token) {
    return Response.json({ message: 'Требуется авторизация администратора' }, { status: 401 })
  }

  try {
    const payload = await verifyToken(token)
    if (
      payload?.internal !== true ||
      !['ADMIN', 'SUPERADMIN'].includes(String(payload?.role || ''))
    ) {
      return Response.json({ message: 'Недостаточно прав' }, { status: 403 })
    }
    return null
  } catch {
    return Response.json({ message: 'Недействительный токен' }, { status: 401 })
  }
}

function getCollectionParam(req: PayloadRequest): string | null {
  const col = String(req.routeParams?.collection || '')
  return ALLOWED_COLLECTIONS.has(col) ? col : null
}

function getGlobalParam(req: PayloadRequest): string | null {
  const slug = String(req.routeParams?.slug || '')
  return ALLOWED_GLOBALS.has(slug) ? slug : null
}

export const adminCmsEndpoints: Endpoint[] = [
  // GET /api/admin-cms/stats
  {
    path: '/admin-cms/stats',
    method: 'get',
    handler: async (req) => {
      const authError = await authorizeInternalAdmin(req)
      if (authError) return authError

      const [
        blogTotal,
        blogPublished,
        blogDrafts,
        blogCategories,
        productsTotal,
        sliderTotal,
        partnersTotal,
        partnersOnCheck,
        mediaTotal,
        mediaPartnersTotal,
      ] = await Promise.all([
        req.payload.count({ collection: 'blog_posts', overrideAccess: true }),
        req.payload.count({
          collection: 'blog_posts',
          where: { status: { equals: 'published' } },
          overrideAccess: true,
        }),
        req.payload.count({
          collection: 'blog_posts',
          where: { status: { equals: 'draft' } },
          overrideAccess: true,
        }),
        req.payload.count({ collection: 'blog_categories', overrideAccess: true }),
        req.payload.count({ collection: 'products', overrideAccess: true }),
        req.payload.count({ collection: 'hero_slider', overrideAccess: true }),
        req.payload.count({ collection: 'partner', overrideAccess: true }),
        req.payload.count({
          collection: 'partner',
          where: { on_check: { equals: true } },
          overrideAccess: true,
        }),
        req.payload.count({ collection: 'media', overrideAccess: true }),
        req.payload.count({ collection: 'media_partners', overrideAccess: true }),
      ])

      return Response.json({
        blog_posts: {
          total: blogTotal.totalDocs,
          published: blogPublished.totalDocs,
          drafts: blogDrafts.totalDocs,
        },
        blog_categories: blogCategories.totalDocs,
        products: productsTotal.totalDocs,
        hero_slider: sliderTotal.totalDocs,
        partner: {
          total: partnersTotal.totalDocs,
          on_check: partnersOnCheck.totalDocs,
        },
        media: mediaTotal.totalDocs + mediaPartnersTotal.totalDocs,
      })
    },
  },

  // GET /api/admin-cms/collections/:collection
  {
    path: '/admin-cms/collections/:collection',
    method: 'get',
    handler: async (req) => {
      const authError = await authorizeInternalAdmin(req)
      if (authError) return authError

      const collection = getCollectionParam(req)
      if (!collection) {
        return Response.json({ message: 'Недопустимая коллекция' }, { status: 400 })
      }

      // @ts-ignore
      const url = new URL(req.url)
      const page = Math.max(1, Number(url.searchParams.get('page')) || 1)
      const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 20))
      const depth = Math.min(3, Math.max(0, Number(url.searchParams.get('depth') ?? 1)))
      const sort = url.searchParams.get('sort') || '-updatedAt'
      const search = url.searchParams.get('search')?.trim()
      const status = url.searchParams.get('status')?.trim()
      const category = url.searchParams.get('category')?.trim()
      const active = url.searchParams.get('active')?.trim()
      const onCheck = url.searchParams.get('on_check')?.trim()
      const blacklist = url.searchParams.get('blacklist')?.trim()
      const type = url.searchParams.get('type')?.trim()

      const andConditions: any[] = []

      if (search) {
        const fields = SEARCH_FIELDS[collection] || ['title']
        andConditions.push({
          or: fields.map((field) => ({ [field]: { like: search } })),
        })
      }

      if (status && status !== 'all') {
        andConditions.push({ status: { equals: status } })
      }
      if (category && category !== 'all') {
        andConditions.push({ category: { equals: Number(category) || category } })
      }
      if (active === 'true' || active === 'false') {
        andConditions.push({ active: { equals: active === 'true' } })
      }
      if (onCheck === 'true' || onCheck === 'false') {
        andConditions.push({ on_check: { equals: onCheck === 'true' } })
      }
      if (blacklist === 'true' || blacklist === 'false') {
        andConditions.push({ blacklist: { equals: blacklist === 'true' } })
      }
      if (type && type !== 'all') {
        andConditions.push({ type: { equals: type } })
      }

      const where = andConditions.length ? { and: andConditions } : undefined

      const result = await req.payload.find({
        collection: collection as any,
        where,
        page,
        limit,
        depth,
        sort,
        overrideAccess: true,
      })

      return Response.json(result, { status: 200 })
    },
  },

  // GET /api/admin-cms/collections/:collection/:id
  {
    path: '/admin-cms/collections/:collection/:id',
    method: 'get',
    handler: async (req) => {
      const authError = await authorizeInternalAdmin(req)
      if (authError) return authError

      const collection = getCollectionParam(req)
      if (!collection) {
        return Response.json({ message: 'Недопустимая коллекция' }, { status: 400 })
      }

      const idOrSlug = String(req.routeParams?.id || '')
      // @ts-ignore
      const url = new URL(req.url)
      const by = url.searchParams.get('by')
      const depth = Math.min(3, Math.max(0, Number(url.searchParams.get('depth') ?? 2)))

      try {
        if (by === 'slug') {
          const found = await req.payload.find({
            collection: collection as any,
            where: { slug: { equals: idOrSlug } },
            limit: 1,
            depth,
            overrideAccess: true,
          })
          if (!found.docs[0]) {
            return Response.json({ message: 'Запись не найдена' }, { status: 404 })
          }
          return Response.json(found.docs[0], { status: 200 })
        }

        const doc = await req.payload.findByID({
          collection: collection as any,
          id: Number(idOrSlug) || idOrSlug,
          depth,
          overrideAccess: true,
        })
        return Response.json(doc, { status: 200 })
      } catch {
        return Response.json({ message: 'Запись не найдена' }, { status: 404 })
      }
    },
  },

  // POST /api/admin-cms/collections/:collection
  {
    path: '/admin-cms/collections/:collection',
    method: 'post',
    handler: async (req) => {
      const authError = await authorizeInternalAdmin(req)
      if (authError) return authError

      const collection = getCollectionParam(req)
      if (!collection) {
        return Response.json({ message: 'Недопустимая коллекция' }, { status: 400 })
      }

      const contentType = req.headers.get('content-type') || ''

      try {
        if (contentType.includes('multipart/form-data')) {
          if (collection !== 'media' && collection !== 'media_partners') {
            return Response.json({ message: 'Загрузка файлов поддерживается только для media' }, { status: 400 })
          }

          const formData = await req.formData!()
          const fileEntry = formData.get('file')
          const alt = String(formData.get('alt') || '').trim()

          if (!fileEntry || typeof fileEntry === 'string') {
            return Response.json({ message: 'Файл не передан' }, { status: 400 })
          }

          const arrayBuffer = await fileEntry.arrayBuffer()
          const buffer = Buffer.from(arrayBuffer)
          const filename = fileEntry.name || `upload-${Date.now()}`

          const doc = await req.payload.create({
            collection: collection as any,
            data: {
              alt: alt || filename.replace(/\.[^.]+$/, ''),
            },
            file: {
              data: buffer,
              mimetype: fileEntry.type || 'application/octet-stream',
              name: filename,
              size: buffer.length,
            },
            overrideAccess: true,
          })

          return Response.json(doc, { status: 201 })
        }

        const body = await req.json!()
        const doc = await req.payload.create({
          collection: collection as any,
          data: body,
          depth: 2,
          overrideAccess: true,
        })
        return Response.json(doc, { status: 201 })
      } catch (err: any) {
        req.payload.logger.error({ msg: 'admin-cms create error', collection, err })
        return Response.json(
          { message: err?.message || 'Ошибка создания записи', errors: err?.data?.errors },
          { status: 400 },
        )
      }
    },
  },

  // PATCH /api/admin-cms/collections/:collection/:id
  {
    path: '/admin-cms/collections/:collection/:id',
    method: 'patch',
    handler: async (req) => {
      const authError = await authorizeInternalAdmin(req)
      if (authError) return authError

      const collection = getCollectionParam(req)
      if (!collection) {
        return Response.json({ message: 'Недопустимая коллекция' }, { status: 400 })
      }

      const id = String(req.routeParams?.id || '')
      try {
        const body = await req.json!()
        const doc = await req.payload.update({
          collection: collection as any,
          id: Number(id) || id,
          data: body,
          depth: 2,
          overrideAccess: true,
        })
        return Response.json(doc, { status: 200 })
      } catch (err: any) {
        req.payload.logger.error({ msg: 'admin-cms update error', collection, id, err })
        return Response.json(
          { message: err?.message || 'Ошибка обновления записи', errors: err?.data?.errors },
          { status: 400 },
        )
      }
    },
  },

  // DELETE /api/admin-cms/collections/:collection/:id
  {
    path: '/admin-cms/collections/:collection/:id',
    method: 'delete',
    handler: async (req) => {
      const authError = await authorizeInternalAdmin(req)
      if (authError) return authError

      const collection = getCollectionParam(req)
      if (!collection) {
        return Response.json({ message: 'Недопустимая коллекция' }, { status: 400 })
      }

      const id = String(req.routeParams?.id || '')
      try {
        await req.payload.delete({
          collection: collection as any,
          id: Number(id) || id,
          overrideAccess: true,
        })
        return Response.json({ deleted: true, id }, { status: 200 })
      } catch (err: any) {
        req.payload.logger.error({ msg: 'admin-cms delete error', collection, id, err })
        return Response.json(
          { message: err?.message || 'Ошибка удаления записи' },
          { status: 400 },
        )
      }
    },
  },

  // GET /api/admin-cms/globals/:slug
  {
    path: '/admin-cms/globals/:slug',
    method: 'get',
    handler: async (req) => {
      const authError = await authorizeInternalAdmin(req)
      if (authError) return authError

      const slug = getGlobalParam(req)
      if (!slug) {
        return Response.json({ message: 'Недопустимый глобал' }, { status: 400 })
      }

      const doc = await req.payload.findGlobal({
        slug: slug as any,
        depth: 2,
        overrideAccess: true,
      })
      return Response.json(doc, { status: 200 })
    },
  },

  // PATCH /api/admin-cms/globals/:slug
  {
    path: '/admin-cms/globals/:slug',
    method: 'patch',
    handler: async (req) => {
      const authError = await authorizeInternalAdmin(req)
      if (authError) return authError

      const slug = getGlobalParam(req)
      if (!slug) {
        return Response.json({ message: 'Недопустимый глобал' }, { status: 400 })
      }

      try {
        const body = await req.json!()
        const doc = await req.payload.updateGlobal({
          slug: slug as any,
          data: body,
          depth: 2,
          overrideAccess: true,
        })
        return Response.json(doc, { status: 200 })
      } catch (err: any) {
        req.payload.logger.error({ msg: 'admin-cms updateGlobal error', slug, err })
        return Response.json(
          { message: err?.message || 'Ошибка сохранения настроек' },
          { status: 400 },
        )
      }
    },
  },
]
