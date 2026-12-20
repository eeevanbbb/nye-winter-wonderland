// Which scenes exist and which creatures live in each. Shared by the server, display, print page and control panel.
export const SCENES = {
  winter: {
    label: 'Winter Wonderland',
    where: 'for a wall',
    blurb: 'A snowy meadow under the aurora, with a frozen pond. Owls fly and perch, deer graze, penguins waddle, skaters glide, and geese, wish lanterns and snowflakes drift through the sky.',
    templates: ['owl', 'deer', 'penguin', 'skater', 'goose', 'lantern', 'snowflake'],
  },
  sky: {
    label: 'Night Sky',
    where: 'for the ceiling',
    blurb: 'Lying on your back in a snowy forest, looking up: aurora overhead, falling snow. Owls, snow geese, wish lanterns and snowflakes drift in every direction.',
    templates: ['owl', 'goose', 'lantern', 'snowflake'],
  },
};
export const DEFAULT_SCENE = 'winter';
