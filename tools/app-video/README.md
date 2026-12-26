# The hero phone's video

`Assets/Video/tasksight.mp4` is a film of this page. The site itself never loads anything from here.

- `living-room.js`: the 3D room and the hand (plain WebGL 2)
- `app-screen.js`: the TaskSight interface drawn over it, the timeline and the spoken lines, copied from the app's source
- `render.mjs`: films it, and writes the video, its poster and `js/app-captions.js`

Open `index.html` to watch it live. To film it again after a change (needs Node 22+, Chrome and ffmpeg):

    node tools/app-video/render.mjs

For quick stills instead, give it times in seconds: `node tools/app-video/render.mjs 5 12.5`
