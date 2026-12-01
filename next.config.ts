import type {NextConfig} from "next";
const config:NextConfig={
 logging:false,
 experimental:{serverActions:{bodySizeLimit:"3mb"}},
 async headers(){return [{source:"/:path*",headers:[{key:"Referrer-Policy",value:"no-referrer"},{key:"X-Content-Type-Options",value:"nosniff"},{key:"X-Frame-Options",value:"DENY"}]},{source:"/tecnico/:path*",headers:[{key:"Cache-Control",value:"private, no-store"},{key:"X-Robots-Tag",value:"noindex, nofollow"}]}];}
};
export default config;
