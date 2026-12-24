import type {Metadata} from 'next';
import '@fontsource-variable/noto-sans/index.css';
import '@fontsource-variable/noto-sans-georgian/index.css';
import '../css/tokens.css';
import '../css/main.css';
import '../css/responsive.css';
import '../css/evolution.css';
import '../css/signature.css';

export const metadata:Metadata={
  title:'Iormughanlo Public School',
  description:'Free university preparation resources for Iormughanlo Public School students.',
  icons:{icon:'/IormughanloPS/assets/favicon.png'}
};
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="az" suppressHydrationWarning><body>
    <div className="ips-signature" aria-hidden="true">
      <svg width="96" height="96" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinejoin="round" focusable="false">
        <path d="M70 18 H39 L20 36 L62 66 L50 80 H21"/>
        <path d="M81 18 H70 L50 40 L80 62 L61 80 H50"/>
      </svg>
      <span className="ips-signature-wordmark">Sezar Labs</span>
      <span className="ips-signature-name">IPS</span>
    </div>
    {children}
  </body></html>;
}
