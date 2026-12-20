// Which scenes exist and which creatures live in each. Shared by the server, display, print page and control panel.
export const SCENES = {
  winter: {
    label: 'Winter Wonderland',
    where: 'for a wall',
    blurb: 'A snowy meadow under the aurora, with a frozen pond. Owls fly and perch, deer graze, penguins waddle, skaters glide, geese and snowflakes drift through the sky, a polar bear sleds, an otter ice-fishes, and, if you’re lucky, Bigfoot.',
    templates: ['owl', 'deer', 'penguin', 'skater', 'goose', 'snowflake', 'bear', 'otter', 'bigfoot'],
  },
  sky: {
    label: 'Night Sky',
    where: 'for the ceiling',
    blurb: 'Lying on your back in a snowy forest, looking up: aurora overhead, falling snow. Owls, snow geese and snowflakes drift in every direction.',
    templates: ['owl', 'goose', 'snowflake'],
  },
};
export const DEFAULT_SCENE = 'winter';
