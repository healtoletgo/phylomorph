// a .form file is bundled as its text (the build's loader: '.form': 'text')
declare module '*.form' {
  const text: string;
  export default text;
}
