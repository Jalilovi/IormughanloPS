import type {Metadata} from 'next';
import '@fontsource-variable/noto-sans/index.css';
import '@fontsource-variable/noto-sans-georgian/index.css';
import '../css/tokens.css';
import '../css/main.css';
import '../css/responsive.css';
import '../css/evolution.css';

export const metadata:Metadata={
  title:'Iormughanlo Public School',
  description:'Free university preparation resources for Iormughanlo Public School students.',
  icons:{icon:'/IormughanloPS/assets/favicon.png'}
};
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="az"><body>{children}</body></html>;
}
