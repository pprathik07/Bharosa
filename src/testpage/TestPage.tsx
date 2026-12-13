/**
 * @name TestPage.tsx
 * @functionality The /tests page: runs the ten required cases in the browser with no network.
 * @layer testpage (UI)
 * @see docs/testing.md §5
 */
import { Fragment, useEffect, useState } from 'react';
import type { JSX } from 'react';
import { phrase } from '../conversation/phrases';
import type { PhraseKey, PhraseParams } from '../domain/outputs';
import { REQUIRED_CASES } from '../testcases/cases';
import type { CaseOutcome } from '../testcases/check';
import { runSafely } from '../testcases/check';

// A reviewer page: always English, so anyone can read it.
function t(key: PhraseKey, params?: PhraseParams): string {
  return phrase(key, 'en', params).text;
}

const BADGE = 'inline-flex rounded-full border-[1.5px] px-3 py-1 text-sm font-bold';

function show(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** Runs the same ten cases as `npm test`, in the browser, with no network (testing.md §5). */
export function TestPage(): JSX.Element {
  const [results, setResults] = useState<readonly CaseOutcome[] | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.title = t('ui_tests_title');
  }, []);

  const runAll = (): void => {
    setResults(REQUIRED_CASES.map((testCase) => runSafely(testCase)));
  };

  const passed = results?.filter((r) => r.passed).length ?? 0;

  return (
    <div className="min-h-screen">
      <div className="bg-banner-bg px-4 py-1 text-center text-sm text-banner-text" role="note">
        <strong>{t('ui_banner_strong')}</strong>, {t('ui_banner')}
      </div>
      <main className="mx-auto flex max-w-[1320px] flex-col gap-4 px-6 pt-4 pb-8 max-md:px-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold">{t('ui_tests_title')}</h1>
            <p className="text-md text-muted">{t('ui_tests_subtitle')}</p>
          </div>
          <div className="flex gap-3">
            <button type="button" className="min-h-14 rounded-md bg-primary-fill px-4 py-2 font-bold text-on-primary hover:bg-primary-hover" onClick={runAll}>
              {t('ui_tests_run')}
            </button>
            <a className="inline-flex min-h-12 items-center rounded-md border-2 border-primary-fill bg-surface px-4 py-2 font-bold text-primary no-underline" href="/">
              {t('ui_tests_back')}
            </a>
          </div>
        </div>
        <p
          className={`rounded-lg border bg-surface px-6 py-4 text-lg font-extrabold ${results === null ? 'border-line' : passed === REQUIRED_CASES.length ? 'border-qualifies text-qualifies' : 'border-not text-not'}`}
          role="status"
        >
          {results === null ? t('ui_tests_not_run') : t('ui_tests_summary', { passed, total: REQUIRED_CASES.length })}
        </p>
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full border-collapse [&_td]:border-b [&_td]:border-line [&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_th]:border-b [&_th]:border-line [&_th]:px-4 [&_th]:py-3 [&_th]:text-left [&_th]:text-sm [&_th]:tracking-wide [&_th]:text-muted [&_th]:uppercase">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">{t('ui_tests_col_case')}</th>
                <th scope="col">{t('ui_tests_col_checks')}</th>
                <th scope="col">{t('ui_tests_col_result')}</th>
              </tr>
            </thead>
            <tbody>
              {REQUIRED_CASES.map((testCase, i) => {
                const outcome = results?.[i];
                const ok = outcome?.checks.filter((c) => c.passed).length ?? 0;
                return (
                  <Fragment key={testCase.id}>
                    <tr>
                      <td className="text-lg font-extrabold">{i + 1}</td>
                      <td>
                        <code className="text-muted">{testCase.id}</code>
                        <p>{testCase.summary}</p>
                        {outcome !== undefined && (
                          <details open={!outcome.passed}>
                            <summary className="min-h-11 cursor-pointer font-bold text-primary">{t('ui_tests_details')}</summary>
                            <ul className="mt-2 pl-4 text-sm">
                              {outcome.checks.map((c, j) => (
                                <li key={j} className={`mb-2 flex flex-col ${c.passed ? '' : 'text-not'}`}>
                                  <span>{c.label}</span>
                                  <span className="text-muted [overflow-wrap:anywhere]">
                                    {t('ui_tests_expected')}: <code>{show(c.expected)}</code>
                                  </span>
                                  <span className="text-muted [overflow-wrap:anywhere]">
                                    {t('ui_tests_actual')}: <code>{show(c.actual)}</code>
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </td>
                      <td>{outcome === undefined ? '—' : <code>{`${String(ok)}/${String(outcome.checks.length)}`}</code>}</td>
                      <td>
                        {outcome === undefined ? (
                          <span className={`${BADGE} border-line-strong text-missing`}>{t('ui_tests_not_run_badge')}</span>
                        ) : outcome.passed ? (
                          <span className={`${BADGE} border-confirmed bg-confirmed-bg text-confirmed`}>{t('ui_tests_pass')}</span>
                        ) : (
                          <span className={`${BADGE} border-not bg-not-bg text-not`}>{t('ui_tests_fail')}</span>
                        )}
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-md text-muted">{t('ui_tests_footnote')}</p>
      </main>
    </div>
  );
}
