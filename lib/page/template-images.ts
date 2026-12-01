// Photos that come with the page templates (lib/page/templates.ts), in
// public/templates/. They're served by the app itself on every hostname
// (proxy.ts leaves /templates/ alone), so pages made from a template look
// finished on any site without an upload. Free Unsplash photos via Picsum.

const TEMPLATE_IMAGE = /^\/templates\/[a-z0-9-]+\.jpg$/;

export const isTemplateImage = (url: string) => TEMPLATE_IMAGE.test(url);

export const templateImage = (name: string) => `/templates/${name}.jpg`;
