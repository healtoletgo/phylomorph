# Licences of these files

Phylomorph is under the Peer Production License ([LICENSE](../../../LICENSE)). Some files here are not, because they are made from works whose licences ask for the same terms on what is made from them. Each of those is a work of its own, under the terms below, and no other file is.

| File                                                       | Licence         | Made from                                                                                                      |
| ---------------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------- |
| `poses-umons.json`, `rules-umons.json`, `links-umons.json` | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) | [UMONS-TAICHI](https://github.com/numediart/UMONS-TAICHI), and for the rules and links also what `rules.json` and `poses.json` are made from |
| `poses-yoga.json`, `links-yoga.json`                       | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)       | [Open Yoga Poses](https://github.com/syntithenai/open-yoga-poses), © Steve Ryan and contributors, and for the links also what `poses.json` is made from |
| `poses.json`, `rules.json`, `links.json`                   | Peer Production License | recordings under CC BY, CC0, the public domain and CMU's own terms. Their credits are in `poses.json`, under `from` |
| `blendshapes.json`                                         | Peer Production License | MakeHuman's pose units (CC0)                                                                                   |

We changed all of them: recordings were put on our body, and poses were found, averaged and named.

- **UMONS-TAICHI** is offered twice. Its record at Zenodo says CC BY 4.0, and its authors' README says CC BY-NC-SA 4.0. We follow the stricter one until its authors say which they mean.
- **No link goes between a tai chi pose of UMONS and a yoga pose.** Each licence would ask for the link to be under it, and one file cannot be under both.
- **`rules.json` is learned without any recording whose licence asks for the same terms**, videos included.
- **CMU** asks that its recordings not be sold by themselves, even converted. They are not here.
- To use Phylomorph without these terms, leave out the files of the first two rows. The library still works with those of the third.

[library-files.ts](../library-files.ts) reads them as one, and `index`, `learn` and `link` write each to its own file by the licence that every recording carries.
