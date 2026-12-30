import React from 'react'
import {createRoot} from 'react-dom/client'
import {Headphones, MessagesSquare, Store} from 'lucide-react'
import Care from './care/Care.jsx'

function LocalGuide(){
  const login = location.pathname === '/signin-with-chatgpt'
  return <main className="local-doc">
    <strong>MercAI Customer Care · Local sandbox</strong>
    <h1>{login ? 'Local identity settings' : 'Explore Customer Care'}</h1>
    <p>{login ? 'Hosted sign-in is unavailable here. For an authenticated test, restart the development process with CARE_LOCAL_ID set to customer or owner. Use only fictional details.' : 'This standalone project includes the support portal and team workspace. Storefront and checkout pages belong to the hosted marketplace.'}</p>
    <a href="/care?view=demo"><Headphones size={21}/> Explore the simulated workspace</a>
    <a href="/care"><Store size={21}/> Open the customer portal</a>
    <a href="/care?view=desk"><MessagesSquare size={21}/> Open the staff desk</a>
    <p>The desk requires an explicit local staff identity. The demo runs independently. See the README for setup and test accounts.</p>
  </main>
}

createRoot(document.getElementById('root')).render(
  /^\/care\/?$/.test(location.pathname) ? <Care/> : <LocalGuide/>
)
