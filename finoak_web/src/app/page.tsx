import { redirect } from 'next/navigation';

/** Root → admin dashboard (login न हो तो proxy /login पर भेज देगा)। */
export default function Home() {
  redirect('/admin');
}
