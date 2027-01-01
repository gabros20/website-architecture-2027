import { Copy } from "../lib/Copy.tsx";
import { Field } from "../lib/Field.tsx";
import type { States } from "../lib/state.ts";
import { Sure } from "../lib/Sure.tsx";

/** What kit.css has, before anything is built with it. */
const kit: States = ({ nav, missing, problems, loading }) => ({
  Buttons: (
    <div className="cluster">
      <button className="button main">{nav.signIn}</button>
      <button className="button">{nav.account}</button>
      <button className="button quiet">{nav.signOut}</button>
      <button className="button main" disabled>
        {nav.signIn}
      </button>
      <Copy text="1" label={nav.account} done={nav.signIn} className="button" />
      <Sure ask={missing.title} yes={nav.signOut} no={nav.account} off={false} run={() => {}} />
    </div>
  ),
  Fields: (
    <div className="card stack">
      <Field label={nav.account}>{(props) => <input className="input" name="one" {...props} />}</Field>
      <Field label={nav.signIn} wrong={problems.failed}>
        {(props) => <input className="input" name="two" defaultValue="2" {...props} />}
      </Field>
      <Field label={nav.label}>
        {(props) => (
          <select className="input" name="three" {...props}>
            <option>{nav.account}</option>
          </select>
        )}
      </Field>
    </div>
  ),
  "Saying something": (
    <div className="stack">
      <p className="notice">{missing.text}</p>
      <p className="notice success">{missing.text}</p>
      <p className="notice danger">{problems.failed}</p>
      <p className="empty">{missing.title}</p>
      <p className="cluster">
        {["", "success", "warning", "danger"].map((kind) => (
          <span className={`badge ${kind}`} key={kind}>
            {nav.account}
          </span>
        ))}
      </p>
      <progress aria-label={loading} value={0.4} />
    </div>
  ),
  "A row with a long name": (
    <ul className="stack">
      {[nav.account, `${missing.text} ${problems.failed}`, "a".repeat(120)].map((name) => (
        <li className="card readable cluster between" key={name}>
          <strong>{name}</strong>
          <button className="button">{nav.signOut}</button>
        </li>
      ))}
    </ul>
  ),
  "A table": (
    <div className="scroll">
      <table className="table">
        <thead>
          <tr>
            <th>{nav.label}</th>
            <th className="num">{nav.account}</th>
          </tr>
        </thead>
        <tbody>
          {[1, 20, 300].map((n) => (
            <tr key={n}>
              <td>{missing.title}</td>
              <td className="num">{n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ),
});
export default kit;
