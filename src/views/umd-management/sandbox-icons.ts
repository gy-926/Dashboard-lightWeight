// srcdoc 只允许 data: 字体。仅预览使用实心图标的组件时加载本地资源。
import icons from '@fortawesome/fontawesome-free/css/fontawesome.min.css?raw';
import solid from '@fortawesome/fontawesome-free/css/solid.min.css?raw';
import font from '@fortawesome/fontawesome-free/webfonts/fa-solid-900.woff2?inline';

export default icons + solid.replace('../webfonts/fa-solid-900.woff2', font);
