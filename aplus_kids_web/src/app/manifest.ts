import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {name:"A+ Kids TV",short_name:"A+ Kids",start_url:"./",display:"browser",background_color:"#ffffff",theme_color:"#071B63"};
}
