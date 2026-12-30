# GOV plugin for Gramps Web

Links places to [GOV](https://gov.genealogy.net), the historical gazetteer of
the Verein für Computergenealogie (CompGen), and shows and transfers its data.

The plugin adds a section to the pages of places:

- **Link:** search GOV by name, or enter a GOV ID or link. Results show their
  type, what they belong to and the distance from the place.
- **View:** names, types, coordinates, population and the administrative,
  church and court divisions the place belonged to in a given year.
- **Transfer:** add single names, the type or the coordinates to the place.
  Existing values are only replaced after confirmation, and names are always
  added as alternative names.

Users who cannot edit see the section on linked places only. Needs a version
of Gramps Web later than 26.12.1.

## How places are linked

The link is a URL of the place, `https://gov.genealogy.net/item/show/<id>`.
The GetGOV Gramplet for Gramps writes the same URL, so places it imported
count as linked. Gramps IDs are not changed.

## Privacy

The browser contacts gov.genealogy.net directly. CompGen therefore sees the
user's IP address and the place: the text searched for, only after a click on
the search button, and the GOV ID of a linked place, whenever its page is
opened.

## Development

```sh
npm install
npm run dev     # builds on changes and serves the plugin on port 8002
npm test
npm run check   # the checks of the plugin mirror
npm run types   # updates src/types.json, the labels of GOV's types
```

With `pluginDevUrl: 'http://localhost:8002/plugin.js'` in the frontend
config, a local Gramps Web loads the plugin from there.

## Licence

The code is under the [MIT licence](LICENSE).

The data the plugin shows and transfers is from
[GOV](https://gov.genealogy.net), a project of the Verein für
Computergenealogie (CompGen), and is
[licensed](https://docs.genealogy.net/gov/) under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The same
applies to `src/types.json`, which has the labels and groups of GOV's
[list of types](https://gov.genealogy.net/types.owl), converted to JSON.
