import React from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

const TOKENS = {
  bg: '#09090B',
  surface: 'rgba(18, 18, 21, 0.92)',
  border: '#242429',
  borderStrong: '#34343C',
  accent: '#BDFF06',
  accentInk: '#09090B',
  text: '#F4F4F5',
  muted: '#A1A1AA',
};

const VfWatermark = () => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      padding: '10px 18px',
      borderRadius: 9999,
      backgroundColor: 'rgba(9, 9, 11, 0.72)',
      border: `1px solid ${TOKENS.borderStrong}`,
      opacity: 0.85,
    }}
  >
    <svg viewBox="0 0 808.91 619.32" width="32" height="24" aria-hidden="true">
      <polygon
        points="280.01 503.14 0 61.46 93.85 61.16 116.36 96.86 277.13 350.14 476.12 0 780.44 0.25 690.82 25.24 551.71 25.22 433.7 232.86 280.01 503.14"
        fill="#fff"
      />
      <polygon
        points="694.1 247.5 646.14 331.7 515.79 331.65 353.41 619.32 303.16 539.55 573.14 61.32 808.91 61.34 760.72 145.37 621.13 145.36 563.13 247.38 694.1 247.5"
        fill="#fff"
      />
      <polygon
        points="437.24 574.52 550 374.9 667.53 374.84 706.99 306.75 707.45 393.52 437.24 574.52"
        fill="#bffc01"
      />
      <polygon points="274.83 271.69 184.48 129.07 389.34 71.53 274.83 271.69" fill="#bffc01" />
      <polygon points="230.05 493.38 80.53 393.49 80.67 258.4 230.05 493.38" fill="#bffc01" />
    </svg>
    <span
      style={{
        fontFamily: "'Geist', system-ui, sans-serif",
        fontSize: 20,
        fontWeight: 700,
        color: TOKENS.text,
        letterSpacing: '-0.02em',
      }}
    >
      Varzea Futsal
    </span>
  </div>
);

export const VarzeaReel = ({
  videoUrl = '',
  title = 'Lance da Várzea',
  subtitle = '',
  tournament = '',
  city = '',
  authorHandle = '@varzeafutsal',
  categoryTag = 'Gols',
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const lowerThirdProgress = spring({
    frame: Math.max(0, frame - 8),
    fps,
    config: { damping: 18, stiffness: 120, mass: 0.8 },
  });

  const translateY = interpolate(lowerThirdProgress, [0, 1], [48, 0]);
  const opacity = interpolate(lowerThirdProgress, [0, 1], [0, 1]);

  const normalizedAuthor = authorHandle
    ? authorHandle.startsWith('@')
      ? authorHandle
      : `@${authorHandle}`
    : '@varzeafutsal';

  const topContext = [categoryTag, tournament].filter(Boolean).join(' · ');
  const subLine = [subtitle, city].filter(Boolean).join(' · ');

  return (
    <AbsoluteFill
      style={{
        backgroundColor: TOKENS.bg,
        fontFamily: "'Geist', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Full-screen vertical 9:16 video */}
      {videoUrl ? (
        <OffthreadVideo
          src={videoUrl}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
        />
      ) : (
        <AbsoluteFill
          style={{
            backgroundColor: '#121215',
            alignItems: 'center',
            justifyContent: 'center',
            color: TOKENS.muted,
            fontSize: 32,
          }}
        >
          Sem videoUrl informado
        </AbsoluteFill>
      )}

      {/* Safe top bar: competition/category pill on left + subtle Varzea Futsal watermark on right */}
      <div
        style={{
          position: 'absolute',
          top: 96,
          left: 52,
          right: 52,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 12,
            padding: '10px 20px',
            borderRadius: 9999,
            backgroundColor: 'rgba(9, 9, 11, 0.82)',
            border: `1px solid ${TOKENS.borderStrong}`,
            maxWidth: '62%',
          }}
        >
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 9999,
              backgroundColor: TOKENS.accent,
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontSize: 22,
              fontWeight: 600,
              color: TOKENS.text,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {topContext || 'Varzea Futsal'}
          </span>
        </div>

        <VfWatermark />
      </div>

      {/* Clean flat lower-third card in bottom third (above Instagram Reels UI safe area) */}
      <div
        style={{
          position: 'absolute',
          left: 52,
          right: 52,
          bottom: 220,
          transform: `translateY(${translateY}px)`,
          opacity,
        }}
      >
        <div
          style={{
            padding: '28px 32px',
            borderRadius: 20,
            backgroundColor: TOKENS.surface,
            border: `1px solid ${TOKENS.borderStrong}`,
            borderLeft: `6px solid ${TOKENS.accent}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div
            style={{
              fontSize: 42,
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: '-0.03em',
              color: TOKENS.text,
            }}
          >
            {title}
          </div>

          {subLine ? (
            <div
              style={{
                fontSize: 25,
                fontWeight: 500,
                lineHeight: 1.3,
                color: TOKENS.muted,
              }}
            >
              {subLine}
            </div>
          ) : null}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              paddingTop: 12,
              borderTop: `1px solid ${TOKENS.border}`,
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 10,
                padding: '8px 18px',
                borderRadius: 9999,
                backgroundColor: TOKENS.accent,
                color: TOKENS.accentInk,
                fontFamily: "'Geist Mono', ui-monospace, monospace",
                fontSize: 22,
                fontWeight: 700,
              }}
            >
              🎥 {normalizedAuthor}
            </div>
            <span
              style={{
                fontFamily: "'Geist Mono', ui-monospace, monospace",
                fontSize: 20,
                color: TOKENS.muted,
              }}
            >
              varzeafutsal.com.br
            </span>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
