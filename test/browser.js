// общее для проверок страницы: браузер и адрес собранного index.html
const path=require('path'),{pathToFileURL}=require('url');let pw;try{pw=require('playwright')}catch{pw=require(path.join(path.dirname(process.execPath),'../lib/node_modules/playwright'))}
module.exports={chromium:pw.chromium,page:pathToFileURL(path.join(__dirname,'..','index.html')).href};
