import { undo } from './model.mjs';
console.log('已恢复上一份本地内容和预览', (await undo()).id);
