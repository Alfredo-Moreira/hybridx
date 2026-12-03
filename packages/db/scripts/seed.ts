import { connect, seedExercises } from '../src/index.ts';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const h = connect(url, 1);
const n = await seedExercises(h.db);
await h.close();
console.log(`exercise seed: ${n} inserted`);
