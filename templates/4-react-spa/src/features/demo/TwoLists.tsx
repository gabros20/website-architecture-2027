import { mutationOptions, QueryClient, useMutation, useMutationState, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { createApi } from "../../../mock/api.ts";
import { createHttp, type Http } from "../../lib/http.ts";
import { getLang, number, useLang, type Lang } from "../../lib/words/index.ts";
import { useDemo } from "./words.ts";
import { z } from "../../lib/zod.ts";
import { loansQuery, takeBack } from "../loans/api.ts";
import { dayFromNow, Loan } from "../loans/loans.ts";

const speeds = [
  ["fast", 50],
  ["normal", 400],
  ["slow", 2000],
] as const;

/** Two copies of the sample API behind one pair of switches. The app itself knows nothing about them. */
const server = { wait: 400, fails: false };

function connect(change: (call: Http) => ReturnType<typeof takeBack>) {
  let api = createApi();
  const client = new QueryClient();
  const call = createHttp(async (path, init) => {
    const { wait, fails } = server;
    await new Promise((done) => setTimeout(done, wait));
    if (fails && init.method === "POST") return Response.json({ error: "The server said no." }, { status: 503 });
    return api(new Request(new URL(path, location.origin), init));
  });
  const query = { ...loansQuery, queryFn: () => call(z.array(Loan), "/loans"), staleTime: Infinity };
  const reset = async () => {
    api = createApi();
    client.setQueryData(
      loansQuery.queryKey,
      await api(new Request(`${location.origin}/api/loans`, { headers: { "accept-language": getLang() } })).then(
        (r) => r.json() as Promise<Loan[]>,
      ),
    );
  };
  return { client, query, change: change(call), reset };
}

/** The obvious way: ask, wait for the answer, then change the list. */
const askFirst = (call: Http) =>
  mutationOptions({
    mutationFn: (id: string) => call(Loan, `/loans/${id}/return`, { method: "POST" }),
    onSuccess: (loan, id, _result, { client }) =>
      client.setQueryData(loansQuery.queryKey, (loans) => loans?.map((old) => (old.id === id ? loan : old))),
  }) as ReturnType<typeof takeBack>;

function useSide({ client, query, change, reset }: ReturnType<typeof connect>) {
  const { data: loans } = useQuery(query, client);
  const { mutateAsync } = useMutation(change, client);
  const [failed, setFailed] = useState(false);
  const onTheWay = useMutationState(
    { filters: { status: "pending" }, select: (m) => m.state.variables as string },
    client,
  );
  const clicked = useRef<{ id: string; at: number }>(undefined);
  const [seen, setSeen] = useState<number>();

  // Runs right after the list on the screen changed, so this is the time the visitor waited.
  useEffect(() => {
    const click = clicked.current;
    if (!click || !loans?.find((loan) => loan.id === click.id)?.back) return;
    clicked.current = undefined;
    setSeen(performance.now() - click.at);
  }, [loans]);

  return {
    loans: loans?.filter((loan) => !loan.back || loan.back >= dayFromNow()) ?? [],
    onTheWay,
    failed,
    seen,
    take(id: string) {
      clicked.current = { id, at: performance.now() };
      setSeen(undefined);
      setFailed(false);
      mutateAsync(id).catch(() => setFailed(true));
    },
    async reset() {
      clicked.current = undefined;
      setSeen(undefined);
      setFailed(false);
      await reset();
    },
  };
}

const time = (ms: number) => (ms < 1000 ? `${number(Math.max(1, ms))} ms` : `${number(ms / 1000, 1)} s`);

function List(props: {
  title: string;
  text: string;
  undone: string;
  side: ReturnType<typeof useSide>;
  take: (id: string) => void;
  onTheWay: string[];
}) {
  const { side } = props;
  const words = useDemo().lab;
  return (
    <section className="side stack" aria-label={props.title}>
      <h3>{props.title}</h3>
      <p className="muted">{props.text}</p>
      <ul className="rows plain">
        {side.loans.map((loan) => (
          <li key={loan.id}>
            <span>
              {loan.toolName} <span className="muted">{loan.member}</span>
            </span>
            {loan.back ? (
              <span className="badge success">{words.back}</span>
            ) : (
              <button
                className="button"
                disabled={props.onTheWay.includes(loan.id)}
                onClick={() => props.take(loan.id)}
              >
                {words.takeBack}
                <span className="sr"> {loan.toolName}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="seen" aria-live="polite">
        {side.failed ? (
          <span className="late">
            {words.saidNo} {props.undone}
          </span>
        ) : side.seen === undefined ? (
          <span className="muted">{side.onTheWay.length ? words.waiting : words.nothing}</span>
        ) : (
          <>
            <strong className="figure">{time(side.seen)}</strong> {words.seen}
          </>
        )}
      </p>
    </section>
  );
}

const [asks, shows] = [connect(askFirst), connect(takeBack)];

// The names of the machines in these two lists come from their own API, so a new language has to ask it again.
let spoken: Lang | undefined;

export function TwoLists() {
  const words = useDemo().lab;
  const lang = useLang();
  useEffect(() => {
    if (spoken && spoken !== lang) for (const side of [asks, shows]) void side.client.invalidateQueries();
    spoken = lang;
  }, [lang]);
  const [wait, setWait] = useState(server.wait);
  const [fails, setFails] = useState(server.fails);
  const [first, second] = [useSide(asks), useSide(shows)];
  const onTheWay = [...first.onTheWay, ...second.onTheWay];
  const take = (id: string) => {
    first.take(id);
    second.take(id);
  };

  return (
    <div className="lab">
      <div className="stack">
        <h3>{words.title}</h3>
        <p>{words.text}</p>
      </div>
      <div className="cluster controls">
        <div className="cluster" role="group" aria-label={words.speed}>
          {speeds.map(([name, ms]) => (
            <button
              key={name}
              className="button"
              aria-pressed={wait === ms}
              onClick={() => setWait((server.wait = ms))}
            >
              {words.speeds[name]}, {time(ms)}
            </button>
          ))}
        </div>
        <label>
          <input type="checkbox" checked={fails} onChange={(e) => setFails((server.fails = e.target.checked))} />
          {words.fails}
        </label>
        <button
          className="button quiet"
          disabled={onTheWay.length > 0}
          onClick={() => void Promise.all([first.reset(), second.reset()])}
        >
          {words.restart}
        </button>
      </div>
      <div className="pair">
        <List {...words.askFirst} side={first} take={take} onTheWay={onTheWay} />
        <List {...words.showFirst} side={second} take={take} onTheWay={onTheWay} />
      </div>
    </div>
  );
}
