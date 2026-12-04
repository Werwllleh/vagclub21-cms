import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Products } from './collections/Products'
import {HeroSlider} from "@/collections/HeroSlider";
import { Meet } from '@/globals/Meet/config'
import { Partner } from '@/collections/Partner'
import { PartnerCategory } from '@/collections/PartnerCategory'
import { en } from '@payloadcms/translations/languages/en'
import { ru } from '@payloadcms/translations/languages/ru'
import { MediaPartners } from '@/collections/MediaPartners'
import { TechnicalWork } from '@/globals/TechnicalWork/config'
import {Policy} from "@/globals/Policy/config";
import { BlogCategory } from '@/collections/BlogCategory'
import { BlogPost } from '@/collections/BlogPost'
import { adminCmsEndpoints } from '@/endpoints/adminCms'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  serverURL: process.env.CMS_URL,
  cors: [String(process.env.SERVER_URL), String(process.env.CMS_URL)],
  csrf: [String(process.env.SERVER_URL), String(process.env.CMS_URL)],
  i18n: {
    supportedLanguages: { en, ru },
  },
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [
    Users,
    Media,
    MediaPartners,
    Products,
    HeroSlider,
    Partner,
    PartnerCategory,
    BlogCategory,
    BlogPost,
  ],
  globals: [TechnicalWork, Meet, Policy],
  endpoints: [...adminCmsEndpoints],
  onInit: async (payload) => {
    try {
      const existing = await payload.count({
        collection: 'blog_categories',
        overrideAccess: true,
      })
      if (existing.totalDocs === 0) {
        const defaults = [
          { title: 'Новости', slug: 'novosti', sort: 10, active: true },
          { title: 'Встречи', slug: 'vstrechi', sort: 20, active: true },
          { title: 'Акции', slug: 'akcii', sort: 30, active: true },
        ]
        for (const cat of defaults) {
          await payload.create({
            collection: 'blog_categories',
            data: cat,
            overrideAccess: true,
          })
        }
        payload.logger.info('Seeded default blog_categories: Новости, Встречи, Акции')
      }
    } catch (err) {
      payload.logger.error({ msg: 'Failed to seed blog_categories', err })
    }
  },
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    push: true,
    pool: {
      connectionString: process.env.DATABASE_URL || '',
    },
  }),
  sharp,
  plugins: [],
})
