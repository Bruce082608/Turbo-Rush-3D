// 打包:把 index.html 引用的脚本全部内联,生成可单独分发的 赛车游戏.html
// 用法:node tools/build.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let count = 0;
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
  const code = fs.readFileSync(path.join(root, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  count++;
  return `<script>/* ${src} */\n${code}\n</script>`;
});
const out = path.join(root, '赛车游戏.html');
fs.writeFileSync(out, html);
console.log(`已内联 ${count} 个脚本 -> ${out} (${(html.length / 1024).toFixed(0)} KB)`);
