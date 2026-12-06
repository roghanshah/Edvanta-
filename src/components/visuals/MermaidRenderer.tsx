import React, { useEffect, useId, useState } from 'react';
import { validateMermaidCode } from '../../utils/visualValidator';

interface MermaidRendererProps {
  code: string;
  title: string;
  onRenderError?: () => void;
}

let mermaidInitialized = false;

export const MermaidRenderer: React.FC<MermaidRendererProps> = ({
  code,
  title,
  onRenderError,
}) => {
  const reactId = useId().replace(/:/g, '');
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const validation = validateMermaidCode(code);
    if (!validation.valid || !validation.sanitized) {
      setFailed(true);
      onRenderError?.();
      return;
    }
    const sanitizedCode = validation.sanitized;

    (async () => {
      try {
        const { default: mermaid } = await import('mermaid');
        if (!active) return;

        if (!mermaidInitialized) {
          mermaid.initialize({
            startOnLoad: false,
            securityLevel: 'strict',
            theme: 'base',
            themeVariables: {
              fontFamily: 'Plus Jakarta Sans, sans-serif',
              primaryColor: '#F3F1EC',
              primaryTextColor: '#111C35',
              primaryBorderColor: '#5B4FE9',
              lineColor: '#4B556B',
              secondaryColor: '#EEF2FF',
              tertiaryColor: '#FAF9F6',
              fontSize: '14px',
            },
            flowchart: {
              htmlLabels: false,
              curve: 'basis',
              padding: 14,
            },
          });
          mermaidInitialized = true;
        }

        const { svg } = await mermaid.render(`edvanta-mermaid-${reactId}`, sanitizedCode);
        if (!active) return;
        // Strip scripts, foreignObject HTML payloads, inline event handlers, and javascript: URIs
        const cleanSvg = svg
          .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
          .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
          .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
          .replace(/javascript\s*:/gi, '');
        setSvgMarkup(cleanSvg);
        setFailed(false);
      } catch {
        if (!active) return;
        setFailed(true);
        onRenderError?.();
      }
    })();

    return () => {
      active = false;
    };
  }, [code, reactId, onRenderError]);

  if (failed || !svgMarkup) {
    return null;
  }

  return (
    <div
      className="flex justify-center p-4 [&>svg]:max-w-full [&>svg]:h-auto"
      role="img"
      aria-label={`Diagram: ${title}`}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
};
