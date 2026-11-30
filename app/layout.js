import './globals.css'

export const metadata = {
  title: 'QuadClash — Four in a row',
  description: 'A 7×7 tactical tic-tac-toe arena for two rivals.'
}
export const viewport = { themeColor: '#10121c', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>
}
