import {unzipSync} from 'fflate';
import {readSheet} from 'read-excel-file/universal-single-thread';
import {ImportError,reviewedColumns} from './csv-import.mjs';

const cellText = value => value instanceof Date ? value.toISOString().slice(0,10) : String(value??'').trim();
const csvRow = cells => cells.map(value=>'"'+value.replaceAll('"','""')+'"').join(',');

export async function budgetWorkbookCsv(encoded){
  const workbook=Buffer.from(encoded,'base64');
  if(!workbook.length||workbook.length>500000)throw new ImportError('Choose an Excel workbook under 500 KB.');
  let rows;
  try{
    // Check the archive directory before expanding the workbook.
    let expanded=0;
    unzipSync(workbook,{filter(entry){
      expanded+=entry.originalSize;
      if(expanded>8*1024*1024)throw new ImportError('This workbook is too large to read.');
      return false;
    }});
    rows=await readSheet(workbook);
  }catch(error){
    if(error instanceof ImportError)throw error;
    throw new ImportError('Choose a valid Excel (.xlsx) workbook.');
  }
  const [head=[],...entries]=rows;
  const headers=head.map(cellText);
  const columns=reviewedColumns.map(name=>headers.indexOf(name));
  if(columns.includes(-1))throw new ImportError('The first worksheet must use the reviewed import columns listed in the README.');
  const records=entries.map(row=>columns.map(index=>cellText(row[index]))).filter(row=>row.some(Boolean));
  return [csvRow(reviewedColumns),...records.map(csvRow)].join('\n');
}
