import { resetDatabase } from './seed.ts'

const dbPath = resetDatabase()
console.log(`Seed do mock restaurado em ${dbPath}`)
