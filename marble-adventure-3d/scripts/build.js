import {build} from 'esbuild'
import {mkdir,copyFile} from 'node:fs/promises'
export async function compile(verify=false) {
  return build({write:!verify,entryPoints:['src/main.js'],bundle:true,minify:true,target:'es2022',format:'iife',
    outfile:verify?'tests/verification-build.js':'game.js',
    define:{__TEST__:String(verify)},legalComments:'eof'})
}
if(process.argv[1].endsWith('build.js')) {
  await compile()
  await mkdir('licenses',{recursive:true})
  await copyFile('node_modules/three/LICENSE','licenses/three.txt')
}
