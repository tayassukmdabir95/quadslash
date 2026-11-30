import { MongoClient } from 'mongodb'

export async function roomsCollection() {
  const uri = process.env.MONGODB_URI
  if (!uri) throw Object.assign(new Error('Online mode needs MONGODB_URI in .env.local. Local mode works without it.'), { status: 503 })
  if (!globalThis.__quadMongo) {
    const client = new MongoClient(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 7000 })
    globalThis.__quadMongo = client.connect().catch(error => { delete globalThis.__quadMongo; throw error })
  }
  const client = await globalThis.__quadMongo
  const rooms = client.db(process.env.MONGODB_DB || 'quadclash').collection('rooms')
  if (!globalThis.__quadIndex) {
    globalThis.__quadIndex = rooms.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(error => { delete globalThis.__quadIndex; throw error })
  }
  await globalThis.__quadIndex
  return rooms
}
