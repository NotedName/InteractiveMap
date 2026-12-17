// ============================================================
//  SMCM CAMPUS MAP — SHARED DATA
//  Single source of truth for building/room/location/graph data.
//  Loaded as a plain script in the browser (map.html includes this
//  before map.js, so these become globals) and required as a plain
//  Node module by scripts/seed-firestore.js for the one-time
//  Firestore migration. No DOM or browser APIs are used here, so it
//  is safe to run in both environments unchanged.
// ============================================================

const CATEGORY = {
  academic:  { color: '#e8a030', bg: 'rgba(232,160,48,0.15)',  label: 'Academic'       },
  facility:  { color: '#3a8fc9', bg: 'rgba(58,143,201,0.15)', label: 'Facility'        },
  religious: { color: '#c94040', bg: 'rgba(201,64,64,0.15)',  label: 'Religious'       },
  admin:     { color: '#2dbb6a', bg: 'rgba(45,187,106,0.15)', label: 'Administration'  },
  gate:      { color: '#9b59b6', bg: 'rgba(155,89,182,0.15)', label: 'Gate'            }
};

const FLOOR_PLANS = {

  // ── Saint Ignatius Building ──────────────────────────────
  'sti-building': {
    name: 'Saint Ignatius Building',
    floors: [
      { id:'1f', label:'1st Floor', rooms: [
        { x:5,y:5,w:90,h:90, color:'#9b59b6', label:'Lobby / Main Entrance', icon:'🚪',
          desc:'Where the main entrance of the school resides and where school visitors can sit around and stay.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['🔒 Security','📋 Visitor Log','🪑 Visitor Area','🚗 Drop-off Zone'], personnel:[] }
      ]},
      { id:'2f', label:'2nd Floor', rooms: [
        { x:5,y:5,w:55,h:45, color:'#2dbb6a', label:"Registrar's Office", icon:'📋',
          desc:"Handles Student Records and Transactions in relation to enrollment and school documents. Primary office for releasing and accepting student forms and processing of all school and student-related documents.",
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['📂 Student Records','📝 Enrollment Services','📄 Document Processing','📬 Form Releasing & Accepting'], personnel:[] },
        { x:63,y:5,w:32,h:45, color:'#e8a030', label:'Cashier / Finance Office', icon:'💰',
          desc:'Involved in all the financial processes and transactions within the school. Handles tuition, enrollment fees, school activity payments, and cashless canteen loading.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['💳 Cashless Payment Loading','💰 Tuition & Enrollment Fees','🧾 School Activity Payments','📋 Official Receipts'], personnel:[] },
        { x:5,y:53,w:90,h:42, color:'#c94040', label:"President's Office", icon:'🏛️',
          desc:"Office of the School President. Administrative hub for school governance and institutional leadership. Appointment required for visits.",
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['📞 Appointment Required','🔒 Security Access','📋 Administrative Services'], personnel:[] }
      ]},
      { id:'3f', label:'3rd Floor', rooms: [
        { x:5,y:5,w:90,h:46, color:'#3a8fc9', label:'PAASCU Room', icon:'📑',
          desc:'Place reserved for PAASCU (Philippine Accrediting Association of Schools, Colleges, and Universities) review materials and accreditation-related activities.',
          schedule:'By appointment / scheduled use',
          amenities:['📑 Reference Materials','🖥️ Computer Workstations','📚 Review Documents'], personnel:[] },
        { x:5,y:54,w:90,h:40, color:'#c94040', label:'Mini Auditorium', icon:'🎭',
          desc:'Place used for classrooms, events, and school activities such as seminars, showcases, class presentations, and recollections. May require permission from the personnel in charge of the facility.',
          schedule:'Varies with Availability and Pre-schedules',
          amenities:['🎤 Stage & AV Equipment','🪑 Audience Seating','🎭 Events & Seminars','🎓 Class Presentations','🙏 Recollection Activities'],
          personnel:[{ name:'Mr. (AVR In-Charge)', email:'' }] }
      ]}
    ]
  },

  // ── Assumption Building ──────────────────────────────────
  'ab': {
    name: 'Assumption Building',
    floors: [
      { id:'1f', label:'1st Floor', rooms: [
        { x:5,y:5,w:90,h:45, color:'#3a8fc9', label:'School Clinic', icon:'🏥',
          desc:'Provides facilities and services for health and wellness of Ignacian-Marians. Offers first aid, dental and physical check-ups, and temporary treatment for some conditions.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed (Varies with school activity)',
          amenities:['🩺 First Aid Services','🦷 Dental Check-Up','🛏️ Rest Beds','💊 Basic Treatment','📋 Health Information'], personnel:[] },
        { x:5,y:53,w:90,h:42, color:'#9b59b6', label:'Previous Guidance Office', icon:'🚪',
          desc:'Used as the old Guidance Office prior to its relocation to the 2nd floor.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['🚪 Administrative Space'], personnel:[] }
      ]},
      { id:'2f', label:'2nd Floor', rooms: [
        { x:5,y:5,w:43,h:42, color:'#2dbb6a', label:'Guidance Office', icon:'🧭',
          desc:'A place to help students navigate through their academic, career, and personal goals. Provides counseling services, enrollee testing, and psychological support.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['🧭 Counseling Services','📝 Enrollee Testing','🎓 Career Guidance','📋 Academic Advising'], personnel:[] },
        { x:52,y:5,w:43,h:42, color:'#2dbb6a', label:'Office of Academics', icon:'🎓',
          desc:"A place that oversees the educational institution's curriculum, faculty, and instructional standards.",
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['📋 Curriculum Management','🎓 Academic Policies','👨‍🏫 Faculty Coordination'], personnel:[] },
        { x:5,y:50,w:55,h:32, color:'#e8a030', label:'JHS Faculty Room', icon:'👨‍🏫',
          desc:'Faculty room for the teachers and advisers of Junior High School classes. Provides workspace, computers, internet, and lounge area.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 7:00 AM – 12:00 PM (may vary)',
          amenities:['💻 Computers','🌐 Internet','🪑 Chairs & Desks','🛋️ Lounge Area','❄️ Air Conditioning'], personnel:[] },
        { x:63,y:50,w:32,h:32, color:'#3a8fc9', label:'Physical Plant Office', icon:'🔧',
          desc:'Manages the physical infrastructure, maintenance, and facilities of the campus.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM',
          amenities:['🔧 Maintenance Services','🏗️ Facilities Management','🛠️ Repair & Upkeep'], personnel:[] }
      ]},
      { id:'3f', label:'3rd Floor', rooms: [
        { x:5,y:5,w:43,h:40, color:'#3a8fc9', label:'ID Room', icon:'🪪',
          desc:'Where student and faculty ID photos are taken and IDs are printed.',
          schedule:'Varies with Availability and Schedule',
          amenities:['📷 Photo Studio','🪪 ID Printing','🖨️ ID Equipment'],
          personnel:[{ name:'Mr. Rizaldy', email:'' }] },
        { x:52,y:5,w:43,h:40, color:'#c94040', label:'JHS Prefect of Students Office', icon:'🏫',
          desc:'Office where the administrative body regulates student conduct, manages disciplinary policies, oversees extracurricular activities, and ensures the general welfare and safety of JHS students.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['📋 Student Records','🏫 Student Welfare','⚖️ Disciplinary Actions'], personnel:[] },
        { x:5,y:48,w:17,h:45, color:'#e8a030', label:'Room AB 301', icon:'🏫',
          desc:'Classroom AB 301 for Junior High School students.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['❄️ Air Conditioning','📚 Books','🪑 Chairs & Desks','📺 Television','📋 Whiteboard'], personnel:[] },
        { x:25,y:48,w:17,h:45, color:'#e8a030', label:'Room AB 302', icon:'🏫',
          desc:'Classroom AB 302 for Junior High School students.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['❄️ Air Conditioning','📚 Books','🪑 Chairs & Desks','📺 Television','📋 Whiteboard'], personnel:[] },
        { x:45,y:48,w:17,h:45, color:'#e8a030', label:'Room AB 303', icon:'🏫',
          desc:'Classroom AB 303 for Junior High School students.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['❄️ Air Conditioning','📚 Books','🪑 Chairs & Desks','📺 Television','📋 Whiteboard'], personnel:[] },
        { x:65,y:48,w:13,h:45, color:'#9b59b6', label:'Sewing Room', icon:'🧵',
          desc:'Place for Ignacian-Marian Students to explore and do sewing lessons and projects. Equipped with sewing machines, fabrics, and materials for TLE classes.',
          schedule:'Depends on scheduled class / activity',
          amenities:['🪡 Sewing Machines','🧵 Fabric & Materials','📐 Pattern Tools'], personnel:[] },
        { x:81,y:48,w:14,h:45, color:'#e8a030', label:'Room AB 305', icon:'🏫',
          desc:'Classroom AB 305 for Junior High School students.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['❄️ Air Conditioning','📚 Books','🪑 Chairs & Desks','📺 Television','📋 Whiteboard'], personnel:[] }
      ]}
    ]
  },

  // ── Saint Joseph Building ────────────────────────────────
  'sjb': {
    name: 'Saint Joseph Building',
    floors: [
      { id:'1f', label:'1st Floor', rooms: [
        { x:5,y:5,w:90,h:90, color:'#c94040', label:'SHS Prefect of Students Office', icon:'🎓',
          desc:'Office of the Senior High School Prefect of Students. Handles student welfare, discipline, and activities for SHS students.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['📋 Student Records','🎓 SHS Student Affairs','⚖️ Student Discipline'], personnel:[] }
      ]},
      { id:'2f', label:'2nd Floor', rooms: [
        { x:5,y:5,w:43,h:90, color:'#3a8fc9', label:'SHS Library', icon:'📚',
          desc:'Senior High School Library. A place to read books and socialize with other people. Provides reference materials, study areas, and library services for SHS students.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['📚 Reference Books','🖥️ Study Computers','🪑 Reading Areas','📖 Academic Resources'], personnel:[] },
        { x:52,y:5,w:43,h:90, color:'#3a8fc9', label:'College Library', icon:'📖',
          desc:'College Library. A place to read books and socialize with other people, providing academic resources, journals, and study spaces for college students.',
          schedule:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
          amenities:['📖 Academic Journals & Books','🖥️ Research Computers','🪑 Study Areas'], personnel:[] }
      ]},
      { id:'3f', label:'3rd Floor', rooms: [
        { x:5,y:5,w:55,h:46, color:'#3a8fc9', label:'CSS Room (Computer Systems Servicing)', icon:'💻',
          desc:'A place where students can learn how to service computer systems, adapted through specific hardware and software setups.',
          schedule:'Varies with Pre-Schedule',
          amenities:['💻 Computers & Workstations','🔧 Servicing Tools','📽️ Projector','📋 Whiteboard'],
          personnel:[{ name:'Mr. Rizaldy', email:'' }] },
        { x:64,y:5,w:31,h:46, color:'#9b59b6', label:'Speech Laboratory', icon:'🎙️',
          desc:'A place where students can study, practice, and assess human speech, helping aid language learning environments to analyze and refine communication skills.',
          schedule:'Varies by schedule',
          amenities:['💻 Computers','🎭 Stage Area','📋 Whiteboard','📽️ Projector','🎙️ Audio Equipment'], personnel:[] },
        { x:5,y:55,w:90,h:40, color:'#e8a030', label:'Classrooms', icon:'🏫',
          desc:'Third floor classrooms for student academic use.',
          schedule:'Varies with Pre-Schedule',
          amenities:['🪑 Chairs & Desks','📋 Whiteboard'], personnel:[] }
      ]},
      { id:'4f', label:'4th Floor', rooms: [
        { x:5,y:5,w:90,h:90, color:'#9b59b6', label:'4th Floor (Future Use)', icon:'🏢', accessible:false,
          desc:'Fourth floor area. Currently designated for future expansion or specific school activities.',
          schedule:'Varies / Restricted Access', amenities:[], personnel:[] }
      ]}
    ]
  },

  // ── Our Lady of Lourdes Building ─────────────────────────
  'ollb': {
    name: 'Our Lady of Lourdes Building',
    floors: [
      { id:'1f', label:'1st Floor', rooms: [
        { x:5,y:5,w:55,h:44, color:'#e8b86d', label:'SMCM / Marian Hotel', icon:'🏨',
          desc:'Lobby of the Marian Hotel, a training facility for Hospitality and Tourism students. Used for practicum and school events.',
          schedule:'Varies with Pre-Schedule',
          amenities:['🛎️ Hotel Reception Training','🏨 Training Rooms','☕ Lounge Area'], personnel:[] },
        { x:63,y:5,w:32,h:44, color:'#2dbb6a', label:'TLE Lab In-Charge Office', icon:'🔧',
          desc:'Place where the person in-charge oversees the TLE Laboratory operations, staff, and administrative tasks.',
          schedule:'Varies', amenities:['📋 Administrative Space','🔧 Lab Oversight'], personnel:[] },
        { x:5,y:52,w:90,h:43, color:'#c94040', label:'SHS STAC / CSA', icon:'🏫',
          desc:'Student activities and council area for Senior High School. Houses the Stock Room and Power Room.',
          schedule:'Varies', amenities:['📦 Stock Room','⚡ Power Room'],
          personnel:[{ name:'Mr. Archie', email:'' }] }
      ]},
      { id:'2f', label:'2nd Floor', rooms: [
        { x:5,y:5,w:28,h:44, color:'#3a8fc9', label:'College Computer Lab 1', icon:'💻',
          desc:'College campus space providing access to desktops, internet, and course specific softwares.',
          schedule:'Varies by class schedule',
          amenities:['💻 Desktop Computers','🌐 Internet Access','🖨️ Printer'], personnel:[] },
        { x:36,y:5,w:28,h:44, color:'#3a8fc9', label:'College Computer Lab 2', icon:'💻',
          desc:'College campus space that provides access to desktops, internet, and course specific softwares.',
          schedule:'Varies by class schedule',
          amenities:['❄️ Air Conditioning','💻 Desktop Computers','🌐 Internet Access','📋 Whiteboard'], personnel:[] },
        { x:67,y:5,w:28,h:44, color:'#3a8fc9', label:'Research Room', icon:'🔍',
          desc:'A place where students can focus on studying, accessing archives, and researching for their academic tasks.',
          schedule:'Varies by schedule',
          amenities:['❄️ Air Conditioning','📚 Books & Archives','💻 Computers','📋 Whiteboard'], personnel:[] },
        { x:5,y:53,w:28,h:42, color:'#e8a030', label:'CAI Room 1', icon:'🏫',
          desc:'Main classroom for Bachelor of Science in Education college students. Used for Computer-Aided Instruction (CAI) classes.',
          schedule:'Varies by class schedule',
          amenities:['💨 Fans','📺 Television','📋 Whiteboard','🪑 Chairs & Desks'], personnel:[] },
        { x:36,y:53,w:28,h:42, color:'#2dbb6a', label:'College Administration Office', icon:'🏢',
          desc:'An office for college administrators. Manages college department operations, faculty coordination, and student affairs.',
          schedule:'Varies by schedule',
          amenities:['❄️ Air Conditioning','💻 Computers','🌐 Internet Access'], personnel:[] },
        { x:67,y:53,w:28,h:42, color:'#2dbb6a', label:'College Faculty Room', icon:'👨‍🏫',
          desc:'A place for college faculty, staffs, and advisers to collaborate, relax, and prepare for classes.',
          schedule:'Varies by schedule',
          amenities:['❄️ Air Conditioning','💻 Workstations','🌐 Internet Access','🛋️ Lounge Area'], personnel:[] }
      ]},
      { id:'3f', label:'3rd Floor', rooms: [
        { x:5,y:5,w:28,h:90, color:'#e8a030', label:'OLLB 301', icon:'🎓',
          desc:'Third floor college classroom (OLLB 301).',
          schedule:'Varies by class schedule',
          amenities:['🪑 Chairs & Desks','💨 Fans','📺 Television','📋 Whiteboard'], personnel:[] },
        { x:36,y:5,w:28,h:90, color:'#e8a030', label:'OLLB 302', icon:'🎓',
          desc:'Third floor college classroom (OLLB 302).',
          schedule:'Varies by class schedule',
          amenities:['🪑 Chairs & Desks','💨 Fans','📺 Television','📋 Whiteboard'], personnel:[] },
        { x:67,y:5,w:28,h:44, color:'#e8a030', label:'OLLB 303', icon:'🎓',
          desc:'Third floor college classroom (OLLB 303).',
          schedule:'Varies by class schedule',
          amenities:['🪑 Chairs & Desks','💨 Fans','📺 Television','📋 Whiteboard'], personnel:[] },
        { x:67,y:52,w:28,h:43, color:'#e8a030', label:'OLLB 304–306', icon:'🎓',
          desc:'Third floor college classrooms (OLLB 304-306).',
          schedule:'Varies by class schedule',
          amenities:['🪑 Chairs & Desks','💨 Fans','📺 Television','📋 Whiteboard'], personnel:[] }
      ]},
      { id:'4f', label:'4th Floor', rooms: [
        { x:5,y:5,w:60,h:90, color:'#2dbb6a', label:'SHS Faculty Room', icon:'👨‍🏫',
          desc:'Faculty room designated for Senior High School faculty and advisers.',
          schedule:'Varies by schedule',
          amenities:['❄️ Air Conditioning','💻 Computers','🌐 Internet Access','🛋️ Lounge Area'], personnel:[] },
        { x:68,y:5,w:27,h:90, color:'#e8a030', label:'OLLB 401', icon:'🏫',
          desc:'Fourth floor classroom / room (OLLB 401).',
          schedule:'Varies by class schedule',
          amenities:['🪑 Chairs & Desks','📋 Whiteboard'], personnel:[] }
      ]},
      { id:'5f', label:'5th Floor', rooms: [
        { x:5,y:5,w:90,h:90, color:'#555555', label:'Not Accessible', icon:'🚫', accessible:false,
          desc:'Fifth floor is not accessible to students, faculty, or visitors.',
          schedule:'Not Accessible',
          amenities:['🚫 Restricted Area'], personnel:[] }
      ]}
    ]
  },

  // ── Santo Niño Building ──────────────────────────────────
  'sto-nino-building': {
    name: 'Santo Niño Building',
    floors: [
      { id:'1f', label:'1st Floor', rooms: [
        { x:5,y:5,w:43,h:36, color:'#3a8fc9', label:'GSCAI Room', icon:'🖥️',
          desc:'A general purpose room mostly used for classes of college students.',
          schedule:'Varies by class schedule',
          amenities:['❄️ Air Conditioning','📺 Television','🪑 Chairs & Desks','📋 Whiteboard'], personnel:[] },
        { x:52,y:5,w:43,h:36, color:'#e8a030', label:'Lecture Room', icon:'🎓',
          desc:'A specialized space designed for educational talks and presentations.',
          schedule:'Varies by class schedule',
          amenities:['❄️ Air Conditioning','📺 Television','🪑 Chairs & Desks','📋 Whiteboard'], personnel:[] },
        { x:28,y:44,w:35,h:30, color:'#c94040', label:'Taekwondo Room', icon:'🥋',
          desc:'Dedicated room for teaching and learning Taekwondo and martial arts classes.',
          schedule:'Varies by Training Schedule',
          amenities:['🥋 Training Mats','🏆 Training Equipment'], personnel:[] },
        { x:66,y:44,w:29,h:30, color:'#2dbb6a', label:'Table Tennis Room', icon:'🏓',
          desc:'Dedicated room for training and practicing Table Tennis.',
          schedule:'Varies by schedule',
          amenities:['🏓 Table Tennis Tables','🏅 Equipment'], personnel:[] },
        { x:5,y:77,w:90,h:18, color:'#9b59b6', label:'Corridor / Lobby', icon:'🚪',
          desc:'First floor corridor and lobby with stairway access.',
          schedule:'Open during school hours',
          amenities:['↕️ Stairway','🚻 Restrooms'], personnel:[] }
      ]},
      { id:'2f', label:'2nd Floor', rooms: [
        { x:5,y:5,w:90,h:28, color:'#c94040', label:'Elementary Prefect of Students Office', icon:'🏫',
          desc:'Administrative office responsible for overseeing student discipline, managing campus life, and organizing extracurricular activities of elementary students.',
          schedule:'Varies by schedule',
          amenities:['📋 Student Records','🏫 Student Welfare','⚖️ Disciplinary Office'], personnel:[] },
        { x:5,y:37,w:22,h:57, color:'#e8a030', label:'GS Room 201', icon:'🏫',
          desc:'Grade School Classroom 201.',
          schedule:'Varies by class schedule',
          amenities:['❄️ Air Conditioning','📺 Television','📋 Whiteboard'], personnel:[] },
        { x:30,y:37,w:22,h:57, color:'#e8a030', label:'GS Room 202', icon:'🏫',
          desc:'Grade School Classroom 202.',
          schedule:'Varies by class schedule',
          amenities:['❄️ Air Conditioning','📺 Television','📋 Whiteboard'], personnel:[] },
        { x:55,y:37,w:22,h:57, color:'#e8a030', label:'GS Room 203', icon:'🏫',
          desc:'Grade School Classroom 203.',
          schedule:'Varies by class schedule',
          amenities:['❄️ Air Conditioning','📺 Television','📋 Whiteboard'], personnel:[] },
        { x:80,y:37,w:15,h:57, color:'#e8a030', label:'GS Room 204', icon:'🏫',
          desc:'Grade School Classroom 204.',
          schedule:'Varies by class schedule',
          amenities:['❄️ Air Conditioning','📺 Television','📋 Whiteboard'], personnel:[] }
      ]},
      { id:'3f', label:'3rd Floor', rooms: [
        { x:5,y:5,w:55,h:50, color:'#2dbb6a', label:'Elementary Faculty Room', icon:'👨‍🏫',
          desc:"A place where the elementary students' faculty, staff, and advisers lounge, prepare lessons, and coordinate.",
          schedule:'Varies by schedule',
          amenities:['❄️ Air Conditioning','🪑 Chairs & Desks','🌐 Internet Access'], personnel:[] },
        { x:64,y:5,w:31,h:50, color:'#3a8fc9', label:'GS Robotics Room', icon:'🤖',
          desc:'Grade School Robotics room for elementary students to learn programming, engineering, and robotic concepts.',
          schedule:'Varies by class schedule',
          amenities:['🤖 Robotics Kits','💻 Computers','🔧 Tools & Materials'], personnel:[] },
        { x:5,y:59,w:90,h:36, color:'#e8a030', label:'Classrooms', icon:'🏫',
          desc:'Third floor classrooms for academic use.',
          schedule:'Varies by class schedule',
          amenities:['📋 Whiteboard','🪑 Chairs & Desks'], personnel:[] }
      ]}
    ]
  },

  // ── Mother Ignacia Building ──────────────────────────────
  'mib': {
    name: 'Mother Ignacia Building',
    floors: [
      { id:'1f', label:'1st Floor', rooms: [
        { x:5,y:5,w:90,h:90, color:'#2dbb6a', label:'Open Space / Lobby', icon:'🌿',
          desc:'A spacious open area where students, faculty, and staff can hang out. Usually used for school events, gatherings, and informal activities.',
          schedule:'Open during school hours',
          amenities:['🌿 Open Space','🪑 Chairs & Desks','💨 Electric Fans'], personnel:[] }
      ]},
      { id:'2f', label:'2nd Floor', rooms: [
        { x:5,y:5,w:43,h:44, color:'#3a8fc9', label:'JHS Library', icon:'📚',
          desc:'A place for junior high school students to foster a culture of reading and support their learning by offering print and digital resources, media literacy, and collaborative learning spaces.',
          schedule:'Varies by schedule',
          amenities:['❄️ Air Conditioning','📚 Books & Resources','🪑 Chairs & Desks','📖 Digital Media'], personnel:[] },
        { x:52,y:5,w:43,h:44, color:'#c94040', label:'STEM Laboratory', icon:'🔬',
          desc:'Used by STEM students for learning and testing out biology, chemistry, and physics experiments.',
          schedule:'Varies by class schedule',
          amenities:['❄️ Air Conditioning','📚 Reference Books','🔬 Lab Equipment','🧫 Specimens','📋 Whiteboard'], personnel:[] },
        { x:5,y:53,w:90,h:42, color:'#3a8fc9', label:'Elementary Computer Laboratory', icon:'💻',
          desc:'A place for elementary students to use computers as part of their learning experience.',
          schedule:'Varies by class schedule',
          amenities:['❄️ Air Conditioning','💻 Desktop Computers','🪑 Chairs & Desks','📋 Whiteboard'], personnel:[] }
      ]},
      { id:'3f', label:'3rd Floor', rooms: [
        { x:5,y:5,w:55,h:46, color:'#c94040', label:'Audio-Visual Room (AVR)', icon:'📽️',
          desc:'Multi-purpose audio-visual room for presentations, film viewing, and school events.',
          schedule:'Varies by scheduled use',
          amenities:['❄️ Air Conditioning','📽️ Projector','🔊 Sound System','🪑 Theatre Seating'], personnel:[] },
        { x:64,y:5,w:31,h:46, color:'#9b59b6', label:'SMCM Museum', icon:'🏛️',
          desc:"The school's museum, preserving the history and heritage of St. Mary's College of Meycauayan, Inc.",
          schedule:'Varies by schedule',
          amenities:['❄️ Air Conditioning','📚 Historical Books','🖼️ Exhibits','🏺 Historical Artifacts','📷 Photo Gallery'], personnel:[] },
        { x:5,y:55,w:90,h:40, color:'#e8a030', label:'Classrooms', icon:'🏫',
          desc:'Third floor classrooms for academic use.',
          schedule:'Varies by class schedule',
          amenities:['📋 Whiteboard','🪑 Chairs & Desks'], personnel:[] }
      ]},
      { id:'4f', label:'4th Floor', rooms: [
        { x:5,y:5,w:90,h:90, color:'#c94040', label:'Chemistry Laboratory', icon:'⚗️',
          desc:'A specialized chemistry laboratory for experiments and advanced scientific research.',
          schedule:'Varies by class schedule',
          amenities:['❄️ Air Conditioning','⚗️ Advanced Equipment','🧪 Lab Materials','🔬 Analytical Tools'], personnel:[] }
      ]}
    ]
  },

  // ── Saint Lazarus Building ───────────────────────────────
  'slaz': {
    name: 'Saint Lazarus Building',
    floors: [
      { id:'1f', label:'1st Floor', rooms: [
        { x:5,y:5,w:90,h:90, color:'#9b59b6', label:'Storage Room', icon:'📦',
          desc:'A place to store school equipment, materials, and supplies for various departments.',
          schedule:'By request / restricted access',
          amenities:['📦 Storage Space','🔒 Secured Area'], personnel:[] }
      ]},
      { id:'2f', label:'2nd Floor', rooms: [
        { x:5,y:5,w:43,h:42, color:'#c94040', label:'CCTV Room', icon:'📹', accessible:false,
          desc:'Security monitoring room where only administrators and certain authorized personnel are allowed to enter.',
          schedule:'Restricted — Authorized Personnel Only',
          amenities:['📹 CCTV Monitors','🔒 Secured Access','🖥️ Monitoring Workstations'], personnel:[] },
        { x:52,y:5,w:43,h:42, color:'#3a8fc9', label:'JHS Computer Lab 1', icon:'💻',
          desc:'Used for computer classes and computer related tasks by the Junior High School students.',
          schedule:'Varies by class schedule',
          amenities:['❄️ Air Conditioning','💻 Desktop Computers','📋 Whiteboard'], personnel:[] },
        { x:5,y:51,w:43,h:44, color:'#3a8fc9', label:'JHS Computer Lab 2', icon:'💻',
          desc:'Used for computer classes and computer related tasks by the Junior High School students.',
          schedule:'Varies by class schedule',
          amenities:['❄️ Air Conditioning','💻 Desktop Computers','📋 Whiteboard'], personnel:[] },
        { x:52,y:51,w:43,h:44, color:'#2dbb6a', label:'ITC Office', icon:'🖥️',
          desc:"Information Technology Center Office. An office for IT professionals managing the school's network infrastructure, computing systems, and digital resources.",
          schedule:'Mon–Fri: school hours',
          amenities:['❄️ Air Conditioning','💻 Computers','🌐 Network Infrastructure','🔧 IT Equipment'],
          personnel:[
            { name:'Mr. Juan Nico (ITC Head)', email:'' },
            { name:'Mr. Christopher', email:'' },
            { name:'Mr. Nolan', email:'' },
            { name:'Mr. Rizaldy', email:'' }
          ] }
      ]}
    ]
  }
};

// ============================================================
//  LOCATION DATA
// ============================================================
const LOCATIONS = [
  { id:'ab', name:'Assumption Building', category:'academic', icon:'🏛️', coords:[120.959928,14.740053],
    model3d:'models/ab.glb', modelCoords:[120.959928,14.740053], modelScale:1, modelRotation:0, modelAltitude:0,
    desc:"Houses several classrooms for Grade Schools and High Schools, facilities for Administration (Guidance, Physical Plant, JHS Faculty), the School Clinic, and an ID Room.",
    hours:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
    amenities:['🏫 JHS Classrooms (AB 301–305)','👨‍🏫 JHS Faculty Room','🏥 School Clinic','🧭 Guidance Office','🔧 Physical Plant Office','🪪 ID Room','🧵 Sewing Room'], photos:[] },
  { id:'sti-building', name:'Saint Ignatius Building', category:'academic', icon:'📖', coords:[120.960042,14.739693],
    model3d:'models/sib.glb', modelCoords:[120.960042,14.739693], modelScale:1, modelRotation:0, modelAltitude:0,
    desc:"Main academic building featuring the Lobby / Main Entrance, Cashier/Finance Office, Registrar's Office, President's Office, PAASCU Room, and the Mini Auditorium.",
    hours:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM | Sun: Closed',
    amenities:["🚪 Lobby / Main Entrance","💰 Cashier / Finance Office","📋 Registrar's Office","🏛️ President's Office","📑 PAASCU Room","🎭 Mini Auditorium"], photos:[] },
  { id:'sto-nino-building', name:'Santo Niño Building', category:'academic', icon:'📚', coords:[120.959201,14.739663],
    model3d:'models/snb.glb', modelCoords:[120.959201,14.739663], modelScale:1, modelRotation:0, modelAltitude:0,
    desc:'Academic Building for Grade School and College Department. Features the GSCAI Room, Lecture Room, Taekwondo Room, Table Tennis Room, Grade School Classrooms (201–204), Elementary Faculty Room, and GS Robotics Room.',
    hours:'Mon–Fri: 7:00 AM – 6:00 PM | Sat: 8:00 AM – 12:00 PM',
    amenities:['🖥️ GSCAI Room','🎓 Lecture Room','🥋 Taekwondo Room','🏓 Table Tennis Room','🏫 GS Classrooms (201–204)','👨‍🏫 Elementary Faculty Room','🤖 GS Robotics Room'], photos:[] },
  { id:'mib', name:'Mother Ignacia Building', category:'academic', icon:'🔬', coords:[120.959387,14.739938],
    model3d:'models/mib.glb', modelCoords:[120.959387,14.739938], modelScale:1, modelRotation:0, modelAltitude:0,
    desc:'Houses the JHS Library, STEM Laboratory, Elementary Computer Laboratory, Audio-Visual Room (AVR), SMCM Museum, and Chemistry Laboratory. Open space on the ground floor.',
    hours:'Mon–Fri: 7:00 AM – 6:00 PM | Sat: 8:00 AM – 12:00 PM',
    amenities:['🌿 Open Space / Lobby','📚 JHS Library','🔬 STEM Laboratory','💻 Elementary Computer Lab','📽️ Audio-Visual Room (AVR)','🏛️ SMCM Museum','⚗️ Chemistry Lab'], photos:[] },
  { id:'ollb', name:'Our Lady of Lourdes Building', category:'academic', icon:'🏫', coords:[120.959239,14.740218],
    model3d:'models/ollb.glb', modelCoords:[120.959239,14.740218], modelScale:1, modelRotation:0, modelAltitude:0,
    desc:'Main area for the College Department and SHS. Features the Marian Hotel (practicum), College Computer Labs, Research Room, CAI Room, College Administration, Faculty Rooms, and OLLB classrooms.',
    hours:'Mon–Fri: 7:00 AM – 6:00 PM | Sat: 8:00 AM – 12:00 PM',
    amenities:['🏨 SMCM / Marian Hotel','💻 College Computer Lab 1 & 2','🔍 Research Room','🏫 CAI Room 1','🏢 College Administration Office','👨‍🏫 College Faculty Room','🎓 OLLB Classrooms (301–401)'], photos:[] },
  { id:'sjb', name:'Saint Joseph Building', category:'academic', icon:'🎓', coords:[120.959660,14.740218],
    model3d:'models/sjb.glb', modelCoords:[120.959660,14.740218], modelScale:1, modelRotation:0, modelAltitude:0,
    desc:'Houses the College & SHS Libraries, Conference Room, SHS Prefect Office, CSS Room, Speech Laboratory, and multiple classrooms.',
    hours:'Mon–Fri: 7:00 AM – 6:00 PM | Sat: 8:00 AM – 12:00 PM',
    amenities:['🎓 SHS Prefect of Students Office','📚 SHS Library','📖 College Library','🤝 Conference Room','💻 CSS Room','🎙️ Speech Laboratory'], photos:[] },
  { id:'slaz', name:'Saint Lazarus Building', category:'academic', icon:'💻', coords:[120.960019,14.740065],
    model3d:'models/slb.glb', modelCoords:[120.960019,14.740065], modelScale:1, modelRotation:0, modelAltitude:0,
    desc:'Houses the JHS Computer Laboratories, CCTV Room, ITC Office, and a Storage Room on the ground floor.',
    hours:'Mon–Fri: 7:00 AM – 5:00 PM | Sat: 8:00 AM – 12:00 PM',
    amenities:['📦 Storage Room','📹 CCTV Room','💻 JHS Computer Lab 1','💻 JHS Computer Lab 2','🖥️ ITC Office'], photos:[] },
  { id:'gym', name:'SMCM Gymnasium', category:'facility', icon:'🏋️', coords:[120.959476,14.739390],
    desc:'Used for P.E. Classes, sports events, and school-wide assemblies. Home court for the Marians. Features basketball/volleyball courts, bleachers, and locker rooms.',
    hours:'Mon–Sat: 6:00 AM – 9:00 PM',
    amenities:['🏀 Basketball Court','🏐 Volleyball Court','🪑 Bleachers','🔒 Locker Rooms'], photos:[],
    model3d:'models/gym_oldcan.glb', modelCoords:[120.959479,14.739383], modelScale:1, modelRotation:30, modelAltitude:1},
  { id:'quadrangle', name:'Quadrangle / Open Court', category:'facility', icon:'🌳', coords:[120.959677,14.739846],
    model3d:'models/quadrangle.glb', modelCoords:[120.959677,14.739846], modelScale:1, modelRotation:0, modelAltitude:0,
    desc:'Central open space for flag ceremonies, outdoor events, and student recreation. The heart of the campus.',
    hours:'Open Daily', amenities:['🏁 Flag Ceremony Area','🎪 Events Space','🌿 Green Space'], photos:[] },
  { id:'centennial-stage', name:'Centennial Stage', category:'facility', icon:'🎭', coords:[120.959772,14.739654],
    model3d:'models/stage_path.glb', modelCoords:[120.959772,14.739654], modelScale:1, modelRotation:0, modelAltitude:0,
    desc:'Commemorative stage used for school celebrations, programs, and special events.',
    hours:'Open for scheduled events', amenities:['🎤 Stage','🌿 Green Space'], photos:[] },
  { id:'gym-canteen', name:'GYM Canteen', category:'facility', icon:'🥤', coords:[120.959493,14.739584],
    desc:'Campus canteen near the gymnasium serving hot meals, snacks, and beverages.',
    hours:'Mon–Sat: 7:00 AM – 5:00 PM', amenities:['🍱 Meals','🧃 Beverages','🪑 Seating'], photos:[] },
  { id:'marian-cafe', name:'Marian Café', category:'facility', icon:'☕', coords:[120.959068,14.740002],
    model3d:'models/cafe.glb', modelCoords:[120.959068,14.740002], modelScale:1, modelRotation:0, modelAltitude:0,
    desc:'Cozy café for students and faculty to relax, study, and enjoy light refreshments.',
    hours:'Mon–Sat: 7:30 AM – 5:00 PM', amenities:['☕ Drinks','🧁 Snacks','🛋️ Lounge'], photos:[] },
  { id:'college-grounds', name:'College Grounds', category:'facility', icon:'🌲', coords:[120.959310,14.740072],
    desc:'Open grounds area for outdoor activities and informal gatherings.',
    hours:'Open Daily', amenities:['🌿 Open Area','🎪 Events Space'], photos:[] },
  { id:'motorcycle-parking', name:'Motorcycle Parking', category:'facility', icon:'🏍️', coords:[120.959526,14.740162],
    desc:'Designated motorcycle parking area for students, faculty, and visitors.',
    hours:'Open during school hours', amenities:['🏍️ Motorcycle Parking','🔒 Secured Area'], photos:[] },
  { id:'chapel', name:'SMCM Chapel', category:'religious', icon:'⛪', coords:[120.959782,14.739542],
    desc:'The school chapel dedicated to the Blessed Virgin Mary. Open for all Ignacian-Marians for mass, adoration, and personal reflection.',
    hours:'Open Daily: 6:00 AM – 7:00 PM',
    amenities:['🙏 Mass & Adoration','🕯️ Prayer Area','⛪ Chapel Services'], photos:[] },
  { id:'macarthur-gate', name:'MacArthur Gate', category:'gate', icon:'🚪', coords:[120.960116,14.739845],
    desc:'Primary Entrance of the Campus (Daang Marian). Security checkpoint and visitor registration. Main access for students, faculty, staff, and visitors.',
    hours:'Mon–Sat: 6:00 AM – 8:00 PM',
    amenities:['🔒 Security Checkpoint','📋 Visitor Log','🚗 Drop-off Zone'], photos:[] },
  { id:'saluysoy-gate', name:'Saluysoy Gate', category:'gate', icon:'🚧', coords:[120.959220,14.739069],
    desc:'Secondary Entrance of the Campus. Security checkpoint and visitor registration near the Gymnasium and Saluysoy road.',
    hours:'Mon–Sat: 6:00 AM – 8:00 PM',
    amenities:['🔒 Security Checkpoint','📋 Visitor Log','🚗 Drop-off Zone'], photos:[] },
  { id:'dormitory', name:'Student Dormitory', category:'facility', icon:'🏠', coords:[120.959350,14.740140],
    desc:'PLACEHOLDER location — reposition using the Pick on Map tool in the admin panel. Added automatically when its 3D model was uploaded; the exact spot on campus hasn\'t been confirmed yet.',
    hours:'', amenities:[], photos:[],
    model3d:'models/dorm.glb', modelCoords:[120.959350,14.740140], modelScale:1, modelRotation:0, modelAltitude:0},
  { id:'covered-court-parking', name:'Covered Court & Parking', category:'facility', icon:'🅿️', coords:[120.959500,14.740100],
    desc:'PLACEHOLDER location — reposition using the Pick on Map tool in the admin panel. Added automatically when its 3D model was uploaded; the exact spot on campus hasn\'t been confirmed yet.',
    hours:'', amenities:[], photos:[],
    model3d:'models/colcourt_park.glb', modelCoords:[120.959500,14.740100], modelScale:1, modelRotation:0, modelAltitude:0},

];

const GRAPH_NODES = [
  { id:'macarthur',         coords:[120.960116,14.739845], label:'MacArthur Gate', locationId:'macarthur-gate' },
  { id:'saluysoy',          coords:[120.959220,14.739069], label:'Saluysoy Gate', locationId:'saluysoy-gate' },
  { id:'quad_center',       coords:[120.959677,14.739846], label:'Quadrangle Center', pathOnly:true },
  { id:'gym_entrance',      coords:[120.959476,14.739390], label:'Gym Entrance', locationId:'gym' },
  { id:'ab_entrance',       coords:[120.959928,14.740053], label:'Assumption Bldg', locationId:'ab' },
  { id:'sti_entrance',      coords:[120.960042,14.739693], label:'St. Ignatius Bldg', locationId:'sti-building' },
  { id:'sto_nino_entrance', coords:[120.959201,14.739663], label:'Santo Niño Bldg', locationId:'sto-nino-building' },
  { id:'mib_entrance',      coords:[120.959387,14.739938], label:'Mother Ignacia Bldg', locationId:'mib' },
  { id:'ollb_entrance',     coords:[120.959239,14.740218], label:'OL of Lourdes Bldg', locationId:'ollb' },
  { id:'sjb_entrance',      coords:[120.959660,14.740218], label:'St. Joseph Bldg', locationId:'sjb' },
  { id:'slaz_entrance',     coords:[120.960090,14.740240], label:'St. Lazarus Bldg', locationId:'slaz' },
  { id:'chapel_entrance',   coords:[120.959782,14.739542], label:'Chapel', locationId:'chapel' }
];
const GRAPH_EDGES = [
  ['macarthur','quad_center',30],['quad_center','macarthur',30],
  ['quad_center','gym_entrance',60],['gym_entrance','quad_center',60],
  ['quad_center','ab_entrance',45],['ab_entrance','quad_center',45],
  ['quad_center','sti_entrance',50],['sti_entrance','quad_center',50],
  ['quad_center','sto_nino_entrance',70],['sto_nino_entrance','quad_center',70],
  ['quad_center','mib_entrance',55],['mib_entrance','quad_center',55],
  ['quad_center','ollb_entrance',65],['ollb_entrance','quad_center',65],
  ['quad_center','sjb_entrance',60],['sjb_entrance','quad_center',60],
  ['quad_center','chapel_entrance',70],['chapel_entrance','quad_center',70],
  ['saluysoy','gym_entrance',50],['gym_entrance','saluysoy',50],
  ['gym_entrance','chapel_entrance',40],['chapel_entrance','gym_entrance',40],
  ['ab_entrance','sti_entrance',50],['sti_entrance','ab_entrance',50],
  ['ab_entrance','slaz_entrance',55],['slaz_entrance','ab_entrance',55],
  ['sjb_entrance','ollb_entrance',40],['ollb_entrance','sjb_entrance',40],
  ['mib_entrance','ollb_entrance',35],['ollb_entrance','mib_entrance',35],
  ['mib_entrance','sto_nino_entrance',45],['sto_nino_entrance','mib_entrance',45]
];


if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CATEGORY, FLOOR_PLANS, LOCATIONS, GRAPH_NODES, GRAPH_EDGES };
}
