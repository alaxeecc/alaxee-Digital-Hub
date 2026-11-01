<template>
  <div class="observatory-artwork" aria-hidden="true">
    <svg class="observatory-map" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" focusable="false">
      <g class="observatory-map-grid">
        <path d="M0 180H1440 M0 360H1440 M0 540H1440 M0 720H1440" />
        <path d="M180 0V900 M360 0V900 M540 0V900 M720 0V900 M900 0V900 M1080 0V900 M1260 0V900" />
        <path d="M0 90H1440 M0 810H1440" />
      </g>
      <g class="observatory-contours">
        <path d="M846 34C958 4 1048 37 1115 76C1190 120 1292 94 1364 166C1433 236 1416 337 1360 402C1304 467 1285 544 1180 578C1074 612 968 555 903 501C835 445 770 382 775 279C780 177 760 79 846 34Z" />
        <path d="M882 82C978 53 1052 75 1118 111C1185 147 1272 128 1325 187C1378 246 1375 323 1321 377C1267 431 1256 501 1168 527C1080 553 990 506 930 458C870 410 820 346 822 274C824 195 811 105 882 82Z" />
        <path d="M918 127C995 102 1060 112 1120 147C1177 181 1250 169 1291 216C1333 263 1328 321 1283 366C1239 410 1224 460 1154 480C1084 500 1014 465 958 423C902 381 864 328 868 269C872 210 864 144 918 127Z" />
        <path d="M952 166C1014 147 1068 151 1120 181C1167 208 1228 201 1263 240C1297 278 1289 323 1252 360C1215 397 1199 433 1142 449C1084 465 1028 433 980 396C932 359 899 314 904 264C909 214 906 180 952 166Z" />
        <path d="M986 207C1032 191 1075 191 1120 216C1157 236 1208 232 1234 262C1260 293 1250 327 1220 355C1190 383 1175 408 1132 419C1088 430 1044 402 1003 369C962 336 934 300 941 264C948 228 951 219 986 207Z" />
        <path d="M1018 246C1050 235 1085 230 1121 250C1148 265 1182 262 1203 285C1224 308 1215 333 1191 354C1168 375 1150 390 1120 393C1089 396 1057 374 1027 349C998 325 975 296 983 273C991 250 995 254 1018 246Z" />
        <path d="M-70 651C72 592 156 634 228 702C298 768 395 769 464 822C512 859 560 912 588 972" />
        <path d="M-78 694C58 637 143 673 211 733C279 793 371 799 437 850C483 886 527 929 558 982" />
        <path d="M-89 736C42 681 127 713 192 767C257 821 347 829 408 876C453 911 495 950 525 1000" />
        <path d="M-96 779C24 728 111 755 174 803C236 850 321 859 380 902C421 932 464 969 492 1018" />
        <path d="M-99 821C10 777 94 799 157 841C218 881 298 888 353 929C393 959 430 991 459 1035" />
      </g>
      <g class="observatory-orbits">
        <circle cx="1120" cy="300" r="74" /><circle cx="1120" cy="300" r="126" />
        <circle cx="1120" cy="300" r="184" /><circle cx="1120" cy="300" r="246" />
        <path d="M1120 28A272 272 0 0 1 1387 249" />
        <path d="M845 342A276 276 0 0 0 1051 573" />
        <path d="M1120 35V565M855 300H1385" />
        <path d="M1120 49V61M1120 539V551M869 300H881M1359 300H1371" />
        <circle class="observatory-origin" cx="1120" cy="300" r="4" />
      </g>
      <g class="observatory-routes">
        <path d="M1120 300L944 196L846 250L744 204" />
        <path d="M1120 300L1275 416L1360 402L1410 468" />
        <path d="M1120 300L1004 490L903 501L820 582" />
        <path d="M846 250l-16 -4 5 15M1360 402l13 -8 -2 16M903 501l-15 -3 7 14" />
      </g>
      <g class="observatory-nodes">
        <circle cx="944" cy="196" r="5" /><circle cx="846" cy="250" r="3" />
        <circle cx="1275" cy="416" r="5" /><circle cx="1004" cy="490" r="4" />
        <circle cx="744" cy="204" r="3" /><circle cx="820" cy="582" r="3" />
      </g>
      <g class="observatory-map-labels">
        <!-- Keep typography in the open lower margin; labels over live widgets reduce readability. -->
        <text x="106" y="806">ALAXEE // SIGNAL ATLAS</text>
        <text x="106" y="826">PERSONAL SYSTEMS / FIELD 01</text>
      </g>
      <g class="observatory-reticle">
        <path d="M1100 300h-22m84 0h-22M1120 280v-22m0 84v-22" />
        <circle cx="1120" cy="300" r="16" />
      </g>
    </svg>
    <span class="observatory-scan"></span>
    <span class="observatory-beacon"></span>
  </div>
</template>