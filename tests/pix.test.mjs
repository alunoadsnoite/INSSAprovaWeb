import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pixPayload} from '../src/lib/pix.ts';
test('Pix uses a fixed amount, normalized receiver and a valid CRC',()=>{
 const p=pixPayload('teste@example.com','Valdenor Tavares','Recife',2000,'buyer123');
 assert(p.includes('540520.00'));assert(p.includes('5916VALDENOR TAVARES'));assert(p.includes('6006RECIFE'));
 let crc=0xffff;for(const b of Buffer.from(p.slice(0,-4))){crc^=b<<8;for(let n=0;n<8;n++)crc=(crc&0x8000)?((crc<<1)^0x1021)&0xffff:(crc<<1)&0xffff;}assert.equal(p.slice(-4),crc.toString(16).toUpperCase().padStart(4,'0'));
});
