import Turntable from './Turntable';
import copy from './generated/chair.json';

export default function Page() {
  return <main>
    <section className="turntable" data-theme="paper">
      <Turntable poster={<img src="/iv/poster.webp" width="1200" height="1200" alt={copy.alt} loading="eager" />}>
        <div className="turntable-label">
          <h2>{copy.heading}</h2>
          <p>{copy.caption}</p>
        </div>
        <span className="turntable-index" aria-hidden="true">01 / 360°</span>
      </Turntable>
    </section>
  </main>;
}
