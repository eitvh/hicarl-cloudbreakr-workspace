import {historyEvents} from '@/features/monitoring/lib/history-events';
import {NextResponse} from 'next/server';
import mysql, {type Pool,type RowDataPacket} from 'mysql2/promise';

const globalDb=globalThis as typeof globalThis & {monitorMysql?:Pool};
export async function GET(request:Request){
 try{
 const database=process.env.IG_SUMMARY_DATABASE;const table=process.env.IG_SUMMARY_TABLE;
 if(!database||!table||![database,table].every(v=>/^[a-zA-Z0-9_]+$/.test(v)))return NextResponse.json({error:'Configure IG_SUMMARY_DATABASE and IG_SUMMARY_TABLE.'},{status:503});
 const pool=globalDb.monitorMysql??=mysql.createPool({host:process.env.CRAWL_DB_HOST,port:Number(process.env.CRAWL_DB_PORT||3306),user:process.env.CRAWL_DB_USERNAME,password:process.env.CRAWL_DB_PASSWORD,database,connectionLimit:3,connectTimeout:10000,dateStrings:true,supportBigNumbers:true,bigNumberStrings:true,multipleStatements:false});
 const [rows]=await pool.query<RowDataPacket[]>({sql:'SELECT * FROM '+mysql.escapeId(database)+'.'+mysql.escapeId(table)+' ORDER BY started_at DESC, attempt_no DESC LIMIT 1000',timeout:15000});
 const params=new URL(request.url).searchParams;
 const source=params.get('source'),region=params.get('region');
 if(rows.length===1000 && params.get('view')==='comparison'){
  const [history]=await pool.query<RowDataPacket[]>({sql:'SELECT * FROM '+mysql.escapeId(database)+'.'+mysql.escapeId(table)+' ORDER BY started_at DESC, attempt_no DESC',timeout:15000});
  return NextResponse.json({rows:history,updatedAt:new Date().toISOString(),limited:false},{headers:{'Cache-Control':'private, no-store'}});
 }
 if(rows.length===1000 && source && region && ['lambda','manual'].includes(source) && ['HK','MY','SG'].includes(region)){
  const [history]=await pool.query<RowDataPacket[]>({sql:'SELECT * FROM '+mysql.escapeId(database)+'.'+mysql.escapeId(table)+' WHERE approach=? AND region_key=? ORDER BY started_at DESC, attempt_no DESC',timeout:15000},[source,region]);
  // The latest action can belong to an attempt that started before the 1,000-row window.
  const eventTimes=historyEvents.map(([field])=>"COALESCE("+mysql.escapeId(field)+", '1000-01-01')").join(',');
  const [actionRows]=await pool.query<RowDataPacket[]>({sql:'SELECT * FROM '+mysql.escapeId(database)+'.'+mysql.escapeId(table)+' ORDER BY GREATEST('+eventTimes+') DESC, started_at DESC, attempt_no DESC, job_id LIMIT 5',timeout:15000});
  let jobRows:RowDataPacket[]=[];
  const seen=new Set<string>();
  for(const row of rows){
   const key=JSON.stringify([row.approach,row.region_key,row.job_id]);
   if(!row.job_id||!row.started_at||seen.has(key))continue;
   seen.add(key);
   jobRows.push(row);
   if(jobRows.length===5)break;
  }
  if(jobRows.length<5){
   const name=mysql.escapeId(database)+'.'+mysql.escapeId(table);
   [jobRows]=await pool.query<RowDataPacket[]>({sql:`SELECT r.* FROM ${name} r JOIN (
    SELECT approach,region_key,job_id,MAX(started_at) started_at FROM ${name}
    WHERE job_id IS NOT NULL AND started_at IS NOT NULL GROUP BY approach,region_key,job_id
    ORDER BY started_at DESC,approach,region_key,job_id LIMIT 5
   ) latest USING (approach,region_key,job_id,started_at)
   ORDER BY r.started_at DESC,r.attempt_no DESC`,timeout:15000});
  }
  const combined=[...rows.filter(row=>row.approach!==source||row.region_key!==region),...history];
  return NextResponse.json({rows:combined,jobRows,actionRows,updatedAt:new Date().toISOString(),limited:false},{headers:{'Cache-Control':'private, no-store'}});
 }
 return NextResponse.json({rows,updatedAt:new Date().toISOString(),limited:rows.length===1000},{headers:{'Cache-Control':'private, no-store'}});
 }catch{return NextResponse.json({error:'Unable to read MySQL run summaries. Check database settings, network access and SELECT permission.'},{status:503});}
}
