import { CollectionConfig, headersWithCors } from 'payload'
import { slugify } from '@/lib/generateSlug'

export const BlogPost: CollectionConfig = {
  slug: 'blog_posts',
  labels: {
    singular: 'Статья блога',
    plural: 'Статьи блога',
  },
  admin: {
    useAsTitle: 'title',
  },
  access: {
    read: () => true,
  },
  hooks: {
    beforeValidate: [
      ({ data }) => {
        if (!data) return data

        if (data.title && !data.slug) {
          data.slug = slugify(String(data.title))
        }

        if (data.status === 'published' && !data.publishedAt) {
          data.publishedAt = new Date().toISOString()
        }

        return data
      },
    ],
  },
  fields: [
    {
      name: 'title',
      label: 'Заголовок',
      type: 'text',
      required: true,
    },
    {
      name: 'slug',
      label: 'Символьная ссылка (slug)',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: {
        description: 'Оставь пустым — сгенерируется из заголовка',
      },
    },
    {
      name: 'status',
      label: 'Статус публикации',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        { label: 'Черновик', value: 'draft' },
        { label: 'Опубликовано', value: 'published' },
      ],
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'category',
      label: 'Тематика',
      type: 'relationship',
      relationTo: 'blog_categories',
      required: true,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'pinned',
      label: 'Закрепить вверху',
      type: 'checkbox',
      defaultValue: false,
      required: true,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'publishedAt',
      label: 'Дата публикации',
      type: 'date',
      admin: {
        position: 'sidebar',
        date: {
          pickerAppearance: 'dayAndTime',
          timeFormat: 'HH:mm',
          displayFormat: 'dd.MM.yyyy HH:mm',
        },
      },
    },
    {
      name: 'readingTime',
      label: 'Время чтения (мин)',
      type: 'number',
      min: 1,
      defaultValue: 3,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'excerpt',
      label: 'Краткое описание (анонс)',
      type: 'textarea',
    },
    {
      name: 'coverImage',
      label: 'Обложка',
      type: 'relationship',
      relationTo: 'media',
    },
    {
      name: 'gallery',
      label: 'Галерея',
      type: 'relationship',
      relationTo: 'media',
      hasMany: true,
    },
    {
      name: 'content',
      label: 'Текст статьи',
      type: 'richText',
    },
    {
      type: 'group',
      name: 'seo',
      label: 'SEO (meta)',
      fields: [
        {
          name: 'title',
          label: 'Meta title',
          type: 'text',
        },
        {
          name: 'description',
          label: 'Meta description',
          type: 'textarea',
        },
      ],
    },
  ],
  endpoints: [
    // GET /api/blog_posts/list?category=novosti&page=1&limit=12
    {
      path: '/list',
      method: 'get',
      handler: async (req) => {
        // @ts-ignore
        const url = new URL(req.url)
        const categorySlug = url.searchParams.get('category')?.trim()
        const pageParam = Number(url.searchParams.get('page'))
        const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1
        const limitParam = Number(url.searchParams.get('limit'))
        const limit = Number.isFinite(limitParam) && limitParam > 0 && limitParam <= 100 ? limitParam : 12

        const nowIso = new Date().toISOString()
        const andConditions: any[] = [
          { status: { equals: 'published' } },
          {
            or: [
              { publishedAt: { less_than_equal: nowIso } },
              { publishedAt: { exists: false } },
            ],
          },
        ]

        if (categorySlug && categorySlug !== 'all') {
          const catRes = await req.payload.find({
            collection: 'blog_categories',
            where: { slug: { equals: categorySlug } },
            limit: 1,
            depth: 0,
          })
          const cat = catRes.docs[0]
          if (!cat) {
            return Response.json(
              {
                docs: [],
                totalDocs: 0,
                totalPages: 0,
                page,
                hasNextPage: false,
              },
              {
                status: 200,
                headers: headersWithCors({ headers: new Headers(), req }),
              },
            )
          }
          andConditions.push({ category: { equals: cat.id } })
        }

        const result = await req.payload.find({
          collection: 'blog_posts',
          where: { and: andConditions },
          depth: 2,
          page,
          limit,
          sort: '-pinned,-publishedAt,-createdAt',
        })

        return Response.json(
          {
            docs: result.docs,
            totalDocs: result.totalDocs,
            totalPages: result.totalPages,
            page: result.page,
            hasNextPage: result.hasNextPage,
          },
          {
            status: 200,
            headers: headersWithCors({ headers: new Headers(), req }),
          },
        )
      },
    },
    // GET /api/blog_posts/i/:slug
    {
      path: '/i/:slug',
      method: 'get',
      handler: async (req) => {
        const slug = req.routeParams?.slug as string | undefined
        if (!slug) {
          return Response.json({ message: 'Slug обязателен' }, { status: 400 })
        }

        const nowIso = new Date().toISOString()
        const result = await req.payload.find({
          collection: 'blog_posts',
          where: {
            and: [
              { slug: { equals: slug } },
              { status: { equals: 'published' } },
              {
                or: [
                  { publishedAt: { less_than_equal: nowIso } },
                  { publishedAt: { exists: false } },
                ],
              },
            ],
          },
          limit: 1,
          depth: 2,
        })

        const post = result.docs?.[0]
        if (!post) {
          return Response.json({ message: 'Статья не найдена' }, { status: 404 })
        }

        return Response.json(post, {
          status: 200,
          headers: headersWithCors({ headers: new Headers(), req }),
        })
      },
    },
  ],
}
