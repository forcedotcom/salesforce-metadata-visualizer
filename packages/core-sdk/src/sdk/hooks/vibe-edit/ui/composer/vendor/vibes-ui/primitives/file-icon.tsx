const EXT_MAP: Record<string, string> = {
  ts: 'typescript',
  tsx: 'react',
  js: 'javascript',
  jsx: 'react',
  mjs: 'javascript',
  cjs: 'javascript',
  css: 'css',
  scss: 'sass',
  sass: 'sass',
  less: 'less',
  styl: 'stylus',
  html: 'html',
  htm: 'html',
  vue: 'vue',
  svelte: 'svelte',
  json: 'json',
  yml: 'yml',
  yaml: 'yml',
  toml: 'config',
  xml: 'xml',
  svg: 'svg',
  md: 'markdown',
  mdx: 'markdown',
  py: 'python',
  rb: 'ruby',
  rs: 'rust',
  go: 'go',
  java: 'java',
  class: 'java',
  kt: 'kotlin',
  kts: 'kotlin',
  scala: 'scala',
  cs: 'c-sharp',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  hxx: 'cpp',
  swift: 'swift',
  dart: 'dart',
  ex: 'elixir',
  exs: 'elixir',
  elm: 'elm',
  hs: 'haskell',
  clj: 'clojure',
  cljs: 'clojure',
  lua: 'lua',
  pl: 'perl',
  php: 'php',
  r: 'R',
  R: 'R',
  sh: 'shell',
  zsh: 'shell',
  bash: 'shell',
  fish: 'shell',
  ps1: 'powershell',
  sql: 'db',
  graphql: 'graphql',
  gql: 'graphql',
  prisma: 'prisma',
  tf: 'terraform',
  zig: 'zig',
  wasm: 'wasm',
  sol: 'db',
  tex: 'tex',
  jl: 'julia',
  nim: 'nim',
  ml: 'ocaml',
  pro: 'prolog',
  d: 'd',
  cr: 'crystal',
  fs: 'f-sharp',
  fsx: 'f-sharp',
  pdf: 'pdf',
  doc: 'word',
  docx: 'word',
  xls: 'xls',
  xlsx: 'xls',
  csv: 'csv',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  ico: 'favicon',
  mp4: 'video',
  mov: 'video',
  webm: 'video',
  mp3: 'audio',
  wav: 'audio',
  ogg: 'audio',
  ttf: 'font',
  woff: 'font',
  woff2: 'font',
  otf: 'font',
  eot: 'font',
  zip: 'zip',
  jar: 'zip',
  gz: 'zip',
  tar: 'zip',
  lock: 'lock',
  erb: 'html_erb',
  haml: 'haml',
  pug: 'pug',
  jade: 'pug',
  ejs: 'ejs',
  hbs: 'mustache',
  handlebars: 'mustache',
  njk: 'nunjucks',
  twig: 'twig',
  slim: 'slim',
  bat: 'windows',
  cmd: 'windows',
  ipynb: 'notebook',
  cls: 'salesforce',
  apex: 'salesforce',
  trigger: 'salesforce',
  component: 'html',
  page: 'html',
};

const FILENAME_MAP: Record<string, string> = {
  'package.json': 'npm',
  'package-lock.json': 'npm',
  '.npmrc': 'npm',
  '.npmignore': 'npm',
  'tsconfig.json': 'tsconfig',
  'tsconfig.build.json': 'tsconfig',
  '.gitignore': 'git',
  '.gitconfig': 'git',
  '.gitattributes': 'git',
  '.gitmodules': 'git',
  '.gitkeep': 'git',
  'dockerfile': 'docker',
  'Dockerfile': 'docker',
  'docker-compose.yml': 'docker',
  'docker-compose.yaml': 'docker',
  '.dockerignore': 'docker',
  '.eslintrc': 'eslint',
  '.eslintrc.js': 'eslint',
  '.eslintrc.cjs': 'eslint',
  '.eslintrc.json': 'eslint',
  '.eslintrc.yml': 'eslint',
  '.eslintignore': 'eslint',
  'eslint.config.js': 'eslint',
  'eslint.config.mjs': 'eslint',
  'eslint.config.ts': 'eslint',
  '.babelrc': 'babel',
  'babel.config.js': 'babel',
  'babel.config.json': 'babel',
  'webpack.config.js': 'webpack',
  'webpack.config.ts': 'webpack',
  'rollup.config.js': 'javascript',
  'vite.config.ts': 'config',
  'vite.config.js': 'config',
  'yarn.lock': 'yarn',
  '.yarnrc': 'yarn',
  '.editorconfig': 'editorconfig',
  '.env': 'config',
  '.env.local': 'config',
  '.env.development': 'config',
  '.env.production': 'config',
  'Makefile': 'makefile',
  'makefile': 'makefile',
  'CMakeLists.txt': 'makefile',
  'Gemfile': 'ruby',
  'Rakefile': 'ruby',
  'Procfile': 'heroku',
  'Jenkinsfile': 'jenkins',
  'LICENSE': 'license',
  'LICENSE.md': 'license',
  'LICENSE.txt': 'license',
  'README.md': 'info',
  'README.txt': 'info',
  'README': 'info',
  'CHANGELOG.md': 'clock',
  'CHANGELOG': 'clock',
  'TODO.md': 'todo',
  'TODO': 'todo',
  '.stylelintrc': 'stylelint',
  'stylelint.config.js': 'stylelint',
  '.prettierrc': 'config',
  'prettier.config.js': 'config',
  'firebase.json': 'firebase',
  '.firebaserc': 'firebase',
  'pom.xml': 'maven',
  'build.gradle': 'gradle',
  '.DS_Store': 'ignored',
  'swagger.json': 'json',
  'swagger.yml': 'json',
};

/**
 * Strips an optional `:N-M` (or `:N`) line-range suffix that
 * consumers append when rendering a partial-file mention chip
 * (e.g. `ProductController.cls:67-83`). Without this, the
 * extension lookup would see `cls:67-83` and fall back to the
 * default icon.
 */
function stripLineRangeSuffix(name: string): string {
  return name.replace(/:\d+(-\d+)?$/, '');
}

export function getIconClass(filename: string): string {
  const basename = stripLineRangeSuffix(filename.split('/').pop() || filename);

  if (FILENAME_MAP[basename]) return FILENAME_MAP[basename];

  const lower = basename.toLowerCase();
  if (FILENAME_MAP[lower]) return FILENAME_MAP[lower];

  const parts = basename.split('.');
  if (parts.length > 2) {
    const ext = parts[parts.length - 1];
    if (ext === 'xml' && parts[parts.length - 2].endsWith('-meta')) {
      const parentExt = parts.slice(0, -1).join('.').split('.').pop()?.replace('-meta', '');
      if (parentExt && EXT_MAP[parentExt]) return EXT_MAP[parentExt];
    }
    if (EXT_MAP[ext]) return EXT_MAP[ext];
  }

  const ext = basename.split('.').pop()?.toLowerCase() || '';
  if (EXT_MAP[ext]) return EXT_MAP[ext];

  return 'default';
}

interface FileIconProps {
  filename: string;
  size?: number;
  className?: string;
}

export function FileIcon({ filename, size = 16, className = '' }: FileIconProps) {
  const iconClass = getIconClass(filename);

  return (
    <span
      className={`seti-icon seti-icon-${iconClass} shrink-0 ${className}`}
      style={{ fontSize: size }}
      aria-hidden="true"
    />
  );
}
