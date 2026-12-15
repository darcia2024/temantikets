/** Travel photos used on public pages. The licences ask for a credit wherever a photo appears. */
export const photos = {
  pyramids: {
    src: "/photos/all-gizah-pyramids.jpg",
    alt: "Tiga piramida Giza di bawah langit biru",
    title: "All Gizah Pyramids",
    by: "Ricardo Liberato (CC BY-SA 2.0)",
    url: "https://commons.wikimedia.org/wiki/File:All_Gizah_Pyramids.jpg",
  },
  cgk: {
    src: "/photos/soekarno-hatta-airport-aerial-view.jpg",
    alt: "Bandara Soekarno-Hatta dilihat dari udara",
    title: "Soekarno-Hatta Airport aerial view",
    by: "Gunawan Kartapranata (CC BY-SA 4.0)",
    url: "https://commons.wikimedia.org/wiki/File:Soekarno-Hatta_Airport_aerial_view.jpg",
  },
  arrivals: {
    src: "/photos/cairo-international-airport-arrivals.jpg",
    alt: "Terminal kedatangan Bandara Internasional Kairo",
    title: "Cairo International Airport Arrivals",
    by: "Ad Meskens (CC BY-SA 3.0)",
    url: "https://commons.wikimedia.org/wiki/File:Cairo_International_Airport_Arrivals.JPG",
  },
  wing: {
    src: "/photos/sunset-on-plane-unsplash.jpg",
    alt: "Sayap pesawat saat matahari terbenam",
    title: "Sunset on plane",
    by: "Jacky Lo (CC0)",
    url: "https://commons.wikimedia.org/wiki/File:Sunset_on_plane_(Unsplash).jpg",
  },
  skyline: {
    src: "/photos/cairo-skyline-nile-river-egypt.jpg",
    alt: "Kota Kairo dan Sungai Nil",
    title: "Cairo skyline, Nile River, Egypt",
    by: "Vyacheslav Argenberg (CC BY 4.0)",
    url: "https://commons.wikimedia.org/wiki/File:Cairo_skyline,_Nile_River,_Egypt.jpg",
  },
  azhar: {
    src: "/photos/the-courtyard-of-al-azhar-mosque-cairo.jpg",
    alt: "Pelataran Masjid Al-Azhar, Kairo",
    title: "The Courtyard of Al-Azhar Mosque",
    by: "Vyacheslav Argenberg (CC BY 4.0)",
    url: "https://commons.wikimedia.org/wiki/File:The_Courtyard_of_Al-Azhar_Mosque,_Cairo,_Egypt.jpg",
  },
  felucca: {
    src: "/photos/felucca-nile-trip-2.jpg",
    alt: "Perahu felucca di Sungai Nil",
    title: "FELUCCA NILE TRIP (2)",
    by: "Myousry6666 (CC BY-SA 4.0)",
    url: "https://commons.wikimedia.org/wiki/File:FELUCCA_NILE_TRIP_(2).jpg",
  },
};

export type PhotoName = keyof typeof photos;
