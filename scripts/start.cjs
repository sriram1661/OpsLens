const {execFileSync} = require("node:child_process")
const {existsSync} = require("node:fs")
const win = process.platform === "win32"
const python = win ? ".venv/Scripts/python.exe" : ".venv/bin/python"
const run = (cmd,...args)=>execFileSync(cmd,args,{stdio:"inherit"})
if (!existsSync(python)) {
  if(win && require("node:child_process").spawnSync("py",["-3","-V"]).status===0)
    run("py","-3","-m","venv",".venv")
  else run(win?"python":"python3","-m","venv",".venv")
}
run(python,"-m","pip","install","-q","--disable-pip-version-check","-r","backend/requirements.txt")
if(!existsSync("node_modules/esbuild")) run(process.execPath,process.env.npm_execpath,"ci")
run(process.execPath,process.env.npm_execpath,"run","build")
run(python,"-m","uvicorn","backend.main:app","--host","127.0.0.1","--port","8000")
