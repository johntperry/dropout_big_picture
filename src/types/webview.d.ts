import type { DetailedHTMLProps, HTMLAttributes } from 'react';

interface WebviewHTMLAttributes extends HTMLAttributes<HTMLElement> {
  src?: string;
  partition?: string;
  allowpopups?: string;
  useragent?: string;
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      webview: DetailedHTMLProps<WebviewHTMLAttributes, HTMLElement>;
    }
  }
}
