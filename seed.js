export const createSeed = () => ({
  currentUser: "A",
  onboarded: false,
  couple: { nameA: "Alex", nameB: "Sam", avatarA: "🥰", avatarB: "💗", createdAt: "2026-09-14T10:00:00", joined: true },
  messages: [
    {id:"m1",from:"A",text:"Hey love ❤️",at:"2026-12-10T09:00:00",type:"text"},
    {id:"m2",from:"B",text:"Heyyy, missed you 🥺",at:"2026-12-10T09:02:00",type:"text"},
    {id:"m3",from:"A",text:"I was literally thinking about you.",at:"2026-12-10T09:03:00",type:"text"},
    {id:"m4",from:"B",text:"You better be 😂❤️",at:"2026-12-10T09:04:00",type:"text"},
    {id:"m5",from:"A",text:"When are we having our next date?",at:"2026-12-10T09:05:00",type:"text"},
    {id:"m6",from:"B",text:"Anytime with you is perfect. 💕",at:"2026-12-10T09:06:00",type:"text"}
  ],
  memories: [
    {id:"mem1",title:"Our first adventure",note:"One of those days I'll never forget.",image:"https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?w=900",at:"2026-11-19",type:"photo"},
    {id:"mem2",title:"Our anniversary ❤️",note:"Another chapter of our story.",image:"",at:"2026-11-19",type:"milestone"},
    {id:"mem3",title:"A little reminder",note:"You make ordinary days feel special.",image:"",at:"2026-10-22",type:"note"}
  ],
  prompts: [
    {id:"p1",question:"What was your first impression of me?",answerA:"Someone I wanted to know better.",answerB:"",date:"2026-12-10"},
    {id:"p2",question:"What's your favourite memory of us?",answerA:"Our first adventure.",answerB:"That unexpected evening together.",date:"2026-12-09"},
    {id:"p3",question:"What makes you feel most loved?",answerA:"Quality time.",answerB:"Little thoughtful gestures.",date:"2026-12-08"},
    {id:"p4",question:"Where would you travel with me?",answerA:"Paris!",answerB:"Somewhere by the beach.",date:"2026-12-07"},
    {id:"p5",question:"Describe us in three words.",answerA:"Crazy, loving, forever.",answerB:"Fun, chaotic, beautiful.",date:"2026-12-06"}
  ],
  dateIdeas: [
    {id:"date1",title:"Sunset picnic",tag:"Outdoors",emoji:"🌅",description:"Pack your favourite snacks and find a quiet spot."},
    {id:"date2",title:"Cook something new",tag:"At home",emoji:"🍝",description:"Choose a recipe neither of you has tried."},
    {id:"date3",title:"Movie night fort",tag:"At home",emoji:"🍿",description:"Blankets, snacks, and a double feature."},
    {id:"date4",title:"Coffee and a walk",tag:"Simple",emoji:"☕",description:"A slow morning with no rush."},
    {id:"date5",title:"Arcade challenge",tag:"Playful",emoji:"🕹️",description:"Winner gets to choose the next date."},
    {id:"date6",title:"Make a playlist",tag:"At home",emoji:"🎧",description:"Build the soundtrack to your story."},
    {id:"date7",title:"Stargazing",tag:"Outdoors",emoji:"✨",description:"Find a quiet place and look up."},
    {id:"date8",title:"Dessert crawl",tag:"Food",emoji:"🍰",description:"Try a new sweet treat together."}
  ],
  favorites:["date1","date3","date5"],
  games:{played:[],scores:{}},
  location:{sharing:true,expiresAt:Date.now()+7200000,lat:6.5244,lng:3.3792,partnerLat:6.527,partnerLng:3.382},
  settings:{theme:"light",notifications:true,partnerSwitcherVisible:true}
});
