export function pixPayload(key:string,recipient:string,city:string,amount:number,id:string){
 const clean=(s:string,max:number)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9 $%*+\-./:]/g,'').toUpperCase().slice(0,max);
 const field=(tag:string,value:string)=>tag+String(value.length).padStart(2,'0')+value;
 const merchant=field('00','BR.GOV.BCB.PIX')+field('01',key);
 let payload=field('00','01')+field('26',merchant)+field('52','0000')+field('53','986')+field('54',(amount/100).toFixed(2))+field('58','BR')+field('59',clean(recipient,25))+field('60',clean(city,15))+field('62',field('05',id.replace(/-/g,'').slice(0,25)))+'6304';
 let crc=0xffff;for(const byte of new TextEncoder().encode(payload)){crc^=byte<<8;for(let bit=0;bit<8;bit++)crc=(crc&0x8000)?((crc<<1)^0x1021)&0xffff:(crc<<1)&0xffff;}
 return payload+crc.toString(16).toUpperCase().padStart(4,'0');
}
