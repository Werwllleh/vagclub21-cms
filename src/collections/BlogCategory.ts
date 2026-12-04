import { CollectionConfig, headersWithCors } from 'payload'
import { slugify } from '@/lib/generateSlug'

export const BlogCategory: CollectionConfig = {
  slug: 'blog_categories',
  labels: {
    singular: 'Тематика блога',
    plural: 'Тематики блога',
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

        return data
      },
    ],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      label: 'Название',
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      label: 'Символьная ссылка (slug)',
      admin: {
        description: 'Автоматически генерируется из названия',
      },
    },
    {
      name: 'sort',
      type: 'number',
      required: true,
      defaultValue: 100,
      label: 'Сортировка',
    },
    {
      name: 'active',
      type: 'checkbox',
      required: true,
      defaultValue: true,
      label: 'Активна',
    },
  ],
  endpoints: [
    {
      path: '/c',
      method: 'get',
      handler: async (req) => {
        const categories = await req.payload.find({
          collection: 'blog_categories',
          where: {
            active: { equals: true },
          },
          limit: 100,
          sort: 'sort',
          depth: 0,
        })

        return Response.json(
          {
            categories: categories.docs,
          },
          {
            status: 200,
            headers: headersWithCors({
              headers: new Headers(),
              req,
            }),
          },
        )
      },
    },
  ],
}
