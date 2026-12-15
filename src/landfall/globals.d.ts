// a .form file is bundled as its text (the build's loader: '.form': 'text')
declare module '*.form' {
  const text: string;
  export default text;
}
// a font is bundled as a data URL (the build's loader: '.woff2': 'dataurl'), so nothing is fetched to draw text
declare module '*.woff2' {
  const url: string;
  export default url;
}
