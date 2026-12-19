import './generated/styles/index.css';
import './generated/styles/chair-lab.css';
import './generated/elements/site-pin.css';
import './generated/elements/site-scene.css';
import './generated/styles/turntable.css';
import copy from './generated/chair.json';

export const metadata = { title: copy.heading, robots: 'noindex' };

export default function Layout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
