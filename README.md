# PR #20291 evidence

Screenshots from the real Canvas (`npm run dev:mock`, conversation view), taken
on Windows at DPR 2 with the PR head plus its fixes applied.

- `canvas-page.png` — full conversation: `$E = mc^2$` and `$e^{i\pi}+1=0$`
  inline, a centered `$$` display block, and the error fallback for invalid
  LaTeX, all inside a real chat reply.
- `canvas-message.png` — the same reply cropped to the rendered Markdown.

Measured on the same render: 3 `.katex` nodes, 1 `.katex-display` with
`text-align: center` and equal left/right gaps, computed font
`KaTeX_Main, "Times New Roman", serif`, superscript box height > 0, MathML copy
1px wide (hidden), 1 `.katex-error`, and the sentence after the invalid formula
still rendered.
