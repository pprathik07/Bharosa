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
    <div className="page">
      <div className="banner" role="note">
        <strong>{t('ui_banner_strong')}</strong>, {t('ui_banner')}
      </div>
      <main className="app tests">
        <div className="tests-head">
          <div>
            <h1 className="tests-title">{t('ui_tests_title')}</h1>
            <p className="hint">{t('ui_tests_subtitle')}</p>
          </div>
          <div className="tests-actions">
            <button type="button" className="button-primary" onClick={runAll}>
              {t('ui_tests_run')}
            </button>
            <a className="button-outline" href="/">
              {t('ui_tests_back')}
            </a>
          </div>
        </div>
        <p className={`card tests-summary${results === null ? '' : passed === REQUIRED_CASES.length ? ' is-pass' : ' is-fail'}`} role="status">
          {results === null ? t('ui_tests_not_run') : t('ui_tests_summary', { passed, total: REQUIRED_CASES.length })}
        </p>
        <div className="card tests-table-wrap">
          <table className="tests-table">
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
                      <td className="tests-num">{i + 1}</td>
                      <td>
                        <code className="tests-id">{testCase.id}</code>
                        <p>{testCase.summary}</p>
                        {outcome !== undefined && (
                          <details className="tests-details" open={!outcome.passed}>
                            <summary>{t('ui_tests_details')}</summary>
                            <ul>
                              {outcome.checks.map((c, j) => (
                                <li key={j} className={c.passed ? 'check-pass' : 'check-fail'}>
                                  <span>{c.label}</span>
                                  <span className="tests-io">
                                    {t('ui_tests_expected')}: <code>{show(c.expected)}</code>
                                  </span>
                                  <span className="tests-io">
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
                          <span className="status status-missing">{t('ui_tests_not_run_badge')}</span>
                        ) : outcome.passed ? (
                          <span className="status status-confirmed">{t('ui_tests_pass')}</span>
                        ) : (
                          <span className="status tone-no">{t('ui_tests_fail')}</span>
                        )}
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="hint">{t('ui_tests_footnote')}</p>
      </main>
    </div>
  );
}
