/* Copy pairs are [Chinese, English]. Chapter IDs are also public links.
   Each comparison opens on the finished view, at the end of its image list. */
const islandNotes = [
  {
    id: 'island-structure',
    topic: ['岛上的邻居', 'Neighbors'],
    title: ['住在隔壁的两个组', 'Two teams next door to each other'],
    blocks: [
      ['我喜欢小岛有一圈看得见的边界。镜头退到海上，海岸线以内就是整个团队。再往里走，岛上有四个街区，每个部门都有自己的一片地方。',
       'I chose an island for its visible edge. Pull back over the water and the whole team fits inside one coastline, from the pier to the hilltop. On your first day you can get a feel for where everyone lives before you know any names.'],
      ['我希望带新同事逛这座岛的时候，能用上「隔壁」这个词。做渡轮航线的同事在码头，做导视的就在隔壁。哪怕第一天还记不住两个组的全名，也可以先记住港口那两栋挨着的楼。',
       'I wanted to be able to say “They’re right next door” when I introduced the team. Ferry Routes works on the waterfront, with Wayfinding in the next building. Even if you forget the team names on your first day, you might remember those two towers.'],
      ['这两个小组都属于港湾交通组。架构图上连着它们的那根线，在这里变成了一条玻璃连廊。点开连廊，能看到港湾交通组的完整名单。',
       'Both teams belong to Harbor Transit. The connecting line on the chart became a glass skybridge. Click it to see the full group roster.'],
      ['我也想过按人数定楼高，但这么一来，最大的团队就会占据岛上最显眼的位置。',
       'I considered making the towers taller to show team size. That would have given the largest team the most prominent spot on the island.'],
      {example: 'windows'},
      ['我更喜欢现在的做法。组里多来一位同事，晚上就多亮一扇窗。',
       'When someone joins the team, one more window lights up at night.']
    ]
  },
  {
    id: 'island-terrain',
    topic: ['岛的全貌', 'The island'],
    title: ['从海上认路', 'Finding your bearings from the sea'],
    blocks: [
      ['在一张平面图上，可以说市集在左上角。可这座岛能转，鼠标一拖，刚才还在左边的市集就跑到了右边。我得给每个街区找一个换了角度也能认出来的特征。',
       'On a flat map I could tell you the market was in the top left corner. Spin the island and it might be on the right. I wanted each district to have something recognizable from any angle.'],
      ['市集的棚架顺着梯田一层层往山上排，票务大厅就在长桥尽头。大厅那排圆窗的形状，借自票根上打出的一串小孔。远看，桥告诉你往哪儿走。走到门口，还能看出这栋楼和车票有点关系。',
       'That’s why I spent so much time on the central mountain. From the harbor, the library sits high on its ridge. From the cable car, the slopes part to reveal the bridge and waterfall. As you turn the island, the profile of the mountain gives you a bearing.'],
      {images: [
        ['rock', ['三角切面', 'Faceted cliffs'], ['左下方的海崖上，阴影碎成一排小三角，远看比港口还醒目。', 'Small triangles of shadow on the lower left draw the eye away from the harbor.']],
        ['smooth', ['圆缓山坡', 'Smooth slopes'], ['山壁光滑了，山腰原来几道横向的岩层也很难分辨了。', 'The smooth slope almost erases the horizontal ledges halfway up the mountain.']],
        ['ridge', ['山脊与河谷', 'Ridge and valley'], ['从港口往上看，山脊上是资料馆，右边的长桥跨过河谷，通向票务街区。', 'Above the harbor, the library sits on the ridge. To the right, the bridge crosses the valley to the ticket district.']]
      ]},
      ['为了看清远处哪些东西最抢眼，我会像平时画画一样，把画面缩到四分之一大小，先看哪几块亮，哪几块暗。我喜欢山脊转过去的地方有一道硬边，山脚跟树林交接的地方又软一些。海水和树林已经够鲜了，橙色就留给港口的钟楼和缆车站。隔着河谷，也能认出回程的车站。',
       'I judge the view much as I would a painting, at a quarter of its size. I want a clear edge where the ridge turns into shadow and a softer one where the slope meets the forest. The blue sea and green canopy leave room for a little orange at the clock tower and cable station. You can pick out the ride home from across the valley.']
    ]
  },
  {
    id: 'island-landmarks',
    topic: ['公共空间', 'Shared places'],
    title: ['大家共用的两栋楼', 'Two buildings for the whole team'],
    blocks: [
      ['岛上最显眼的位置，我留给了公共资料馆。每个组都有自己的楼，资料馆里的图册和指南却是谁都用得上的。把它放在山顶，新人刚下船，抬头就能看见。',
       'I gave the most visible site on the island to the public library. Each team has a building of its own, but everyone can use the guides and reference books. New arrivals can spot the library from the pier and keep it in sight as they explore the other districts.'],
      ['另一栋是 AI 工具馆。做设计工具时，我大部分心思都花在它能帮人做些什么上。到了岛上，我倒想先让人对里面的东西好奇。比如把相机镜头里小小的光圈放大到一层楼那么高，远远就能看到它在动。',
       'The other shared building is the AI gallery. When I design a tool, I spend most of my time thinking about what people can do with it. Here, I wanted to make them curious enough to step inside. I made the tiny aperture of a camera lens a whole story tall so that you could see it move from across the trees.'],
      {images: [
        ['lab-old', ['平屋顶', 'Flat roof'], ['从斜上方看，入口旁的小望远镜很容易被白色屋顶挡住。', 'From above, the broad roof draws attention away from the little telescope by the door.']],
        ['iris-closed', ['光圈收拢', 'Iris closed'], ['九片叶片收拢，蓝色镜片只露出中心的一点。', 'The nine blades close around a small spot of blue glass.']],
        ['iris-open', ['光圈张开', 'Iris open'], ['工具馆的光圈一直在缓缓开合，站在远处也能看见镜片的蓝光。', 'The aperture slowly opens and closes. Its blue lens is visible from a distance.']]
      ]},
      ['两栋楼的屋顶都能动。工具馆的光圈自己开合，资料馆的天球仪可以伸手去拨。往旁边一拖，整座岛就到了傍晚。松手，天色又慢慢恢复。即使这趟没打算查资料，也有个理由去一趟山顶。',
       'You can play with the globe on the library roof. Drag it sideways and evening light falls across the slopes. Let go and the original light returns. It gives you a reason to visit the hilltop even when you have no research to do.']
    ]
  },
  {
    id: 'island-camera',
    topic: ['找人和闲逛', 'Getting around'],
    title: ['留给闲逛的二十几秒', 'Twenty seconds to look around'],
    blocks: [
      ['如果只是急着找一位同事，我自己也会先用搜索。知道名字，点一下就能看到他在哪儿。要核对整组名单，列表从上往下扫一眼更方便。没必要为了看一眼名字，先学会怎么转一张三维地图。',
       'When I need a colleague in a hurry, I use search. Select a name and the camera takes you straight to that person. To check the whole team, I scan the list. Neither task should require a lesson in 3D navigation.'],
      ['可带一个刚来的同事逛办公室，我大概会绕点路，顺便指给他看沿途还有谁。岛上的缆车就是为这点闲工夫留的。它从港口出发，越过树梢，到山腰要二十多秒。路过第一座索塔时，镜头往外让一点，刚好能看见对面那辆车从瀑布前经过。',
       'Showing a new colleague around the office, I’d probably take a detour to point out who else works along the way. I left room for that kind of detour on the island. The cable car takes just over twenty seconds to climb from the harbor. At the first tower the view opens up as a second cabin passes in front of the falls.'],
      {images: [
        ['cable-old', ['近景', 'Close view'], ['靠近车厢时，视线很自然地跟着车走，桥面已经出了画。', 'Follow the cabin closely and the bridge deck slips out of the frame.']],
        ['cable', ['沿途风景', 'Along the route'], ['从缆车旁望过去，可以同时看见河谷上方的长桥和山腰的车站。', 'A wider view takes in the hillside station and the bridge across the valley.']]
      ]},
      ['这段路随时可以离开。看到哪栋房子有意思，拖一下画面，镜头就交还给你了。',
       'If a building catches your eye, drag the view to leave the ride and look around on your own.']
    ]
  },
  {
    id: 'island-review',
    topic: ['用 AI 造物', 'Making with AI'],
    title: ['岛上的风', 'A breeze at the tip of the cursor'],
    blocks: [
      ['这次用 AI 做东西，最让我觉得好玩的是岛上的风。',
       'The part I most enjoyed making with AI was the wind.'],
      ['在交互稿上，我大概会给树林标一句「鼠标划过，树随风摆动」。光看这句话，很难说清楚我想要的风有多大。说实话，一开始我自己也没想清楚。',
       'In a design file I might have left a note to make the trees sway as the pointer passes. With a mouse in my hand, I wanted a flick of the wrist to brush just a few treetops. A long sweep up the hill should send a gust ahead of me, with trees in the distance still moving after I stop.'],
      ['我让 AI 用 Three.js 把这片树林做出来，先在浏览器里试。手腕轻轻一动，我只想碰一下眼前那几棵树。要是从山脚一直扫到山顶，就想看到风顺着手的方向吹过去。最在意的是停手以后的那一小段，鼠标已经停住了，远一点的树梢还在晃。',
       'AI helped me write the Three.js code to turn the speed and direction of the mouse into wind. Playing with it in the browser, I found I cared most about the moment after I stopped. The tips of the trees still leaned forward a little before springing back.'],
      ['做 Paige 时，我花了不少功夫研究怎么把需求说清楚，好让 AI 把页面做对。做这阵风的时候，顺序刚好倒过来了。我得先让它吹起来，自己玩上一会儿，才知道想要什么。',
       'With Paige, I spent a long time figuring out how to make a brief clear enough for AI to build the right screens. With the wind, the order was reversed. I had to get it blowing and play with it for a while before I knew what I wanted.']
    ]
  }
];
