import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
const files={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/game.js':'game.js'}
const types={js:'text/javascript',html:'text/html',css:'text/css'}
export async function serve(port,script) {
  const server=createServer(async(req,res)=>{
    const file=files[req.url]
    if(typeof file!=='string'){res.writeHead(404);res.end();return}
    try {
      const data=file==='game.js'&&script?script:await readFile(file)
      res.writeHead(200,{'Content-Type':types[file.split('.').pop()]+'; charset=utf-8','Cache-Control':'no-store'})
      res.end(data)
    } catch {res.writeHead(500);res.end()}
  })
  await new Promise((resolve,reject)=>server.on('error',reject).listen(port,'127.0.0.1',resolve))
  return server
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const server=await serve(4187)
  console.log('Marble Adventure 3D   http://127.0.0.1:'+server.address().port+'/')
}
