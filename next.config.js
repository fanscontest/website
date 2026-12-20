/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    // Serve shared pages from the App Router. An explicit member action opens the browser workspace.
    const areas = ['home','play','explore','spaces','host','activity','settings','notifications','tournaments',
      'buddy-boards','signup','login','reset-password','result','member','channel','participation','submission']
    return { beforeFiles: [
      ...areas.map(area => ({source: '/' + area + '/:rest*', destination: '/api/browser/' + area + '/:rest*'})),
      {source:'/help/:rest+', destination:'/api/browser/help/:rest+'},
      {source:'/contest/:id', has:[{type:'query', key:'view',value:'entry|gallery|member'}], destination:'/api/browser/contest/:id'},
      {source:'/contest/:id', has:[{type:'query',key:'accessCode'}], destination:'/api/browser/contest/:id'},
      {source:'/space/:id', has:[{type:'query',key:'accessCode'}], destination:'/api/browser/channel/:id'},
      {source:'/manifest.webmanifest', destination:'/api/browser/manifest.webmanifest'},
    ], afterFiles: [], fallback: [] }
  },
  async headers() {
    return [
      {
        source: "/.well-known/apple-app-site-association",
        headers: [{ key: "Content-Type", value: "application/json" }],
      },
    ];
  },
};

module.exports = nextConfig;
