import React from 'react';
import { Composition } from 'remotion';
import { VarzeaReel } from './VarzeaReel.jsx';

export const RemotionRoot = () => {
  return (
    <Composition
      id="VarzeaReel"
      component={VarzeaReel}
      durationInFrames={450}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{
        videoUrl: '',
        title: 'Golaço na decisão da várzea',
        subtitle: 'Final eletrizante com ginásio lotado',
        tournament: 'Copa Série A Benevides',
        city: 'Benevides/PA',
        authorHandle: '@parafutsaltv',
        categoryTag: 'Gols',
      }}
    />
  );
};
