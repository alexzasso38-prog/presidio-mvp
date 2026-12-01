import "./style.css";
export const metadata={title:"Presidio",description:"Gestione delle segnalazioni operative"};
export default function Layout({children}:{children:React.ReactNode}) {
 return <html lang="it"><body>{children}</body></html>;
}
