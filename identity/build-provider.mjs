import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const source=await readFile(new URL('./provider.mjs',import.meta.url),'utf8');
if(createHash('sha256').update(source).digest('hex')!=='dbd87c984f7b069f492f1aa618c1cca48c94943abd2be4698976dace28f2f3d9')throw Error('Revalidate shared provider pin');
const dev=source.replace('api.mainnet-beta.solana.com','api.devnet.solana.com')
 .replace('5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d','EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG')
 .replace('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v','4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU');
await writeFile(new URL('./provider-devnet.mjs',import.meta.url),dev);
