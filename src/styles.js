import {css} from 'lit'

export const styles = css`
  :host {
    display: block;
    color: var(--md-sys-color-on-surface);
  }

  h4 {
    margin: 24px 0 4px;
    font-size: 1em;
    font-weight: 500;
  }

  p {
    margin: 0 0 12px;
  }

  a {
    color: var(--mdc-theme-secondary, var(--md-sys-color-primary));
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline;
  }

  .secondary {
    font-size: 0.88em;
    color: var(--md-sys-color-on-surface-variant);
  }

  .error {
    color: var(--md-sys-color-error);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 10px 0;
    border-bottom: 1px solid var(--md-sys-color-outline-variant);
  }

  li:last-child > .row {
    border-bottom: 0;
  }

  .main {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .muted .value {
    color: var(--md-sys-color-on-surface-variant);
  }

  .end {
    display: flex;
    flex: none;
    align-items: center;
    gap: 12px;
  }

  .present {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .levels {
    padding-left: 20px;
  }

  .levels li {
    padding-top: 2px;
  }

  form {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }

  label {
    display: block;
    margin-bottom: 4px;
  }

  .query {
    flex: 1 1 240px;
    min-width: 0;
  }

  .year {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 16px;
  }

  .year label {
    margin: 0;
  }

  .year input {
    width: 6em;
  }

  input {
    box-sizing: border-box;
    width: 100%;
    height: 48px;
    padding: 10px 12px;
    border: 1px solid var(--md-sys-color-outline);
    border-radius: 8px;
    background-color: var(--md-sys-color-surface);
    color: var(--md-sys-color-on-surface);
    font: inherit;
    font-size: 1rem;
  }

  input:focus {
    outline: 2px solid var(--md-sys-color-primary);
    outline-offset: -1px;
  }

  .query-button {
    align-self: flex-end;
    padding-bottom: 4px;
  }

  .hint {
    margin-top: 8px;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 8px 0;
  }

  .chip {
    min-height: 34px;
    padding: 0 14px;
    border: 1px solid var(--md-sys-color-outline-variant);
    border-radius: 8px;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 0.88em;
    cursor: pointer;
  }

  .chip[aria-pressed='true'] {
    border-color: var(--md-sys-color-primary);
    background-color: var(--md-sys-color-surface-container-highest);
    font-weight: 500;
  }

  .chip:focus-visible {
    outline: 2px solid var(--md-sys-color-primary);
    outline-offset: 2px;
  }

  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    margin-top: 24px;
  }

  md-circular-progress {
    --md-circular-progress-size: 32px;
  }

  @media (max-width: 500px) {
    .result {
      flex-wrap: wrap;
      gap: 4px 16px;
    }

    .result .main {
      flex-basis: 100%;
    }
  }
`
