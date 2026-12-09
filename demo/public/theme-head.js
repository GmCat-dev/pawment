/* set the saved Day/Night choice before the page paints (light by default) */
(function(){var t="light",m=document.cookie.match(/(?:^|; )gmcat-theme=(dark|light)/);if(m)t=m[1];else try{t=localStorage.getItem("gmcat-theme")==="dark"?"dark":"light"}catch(e){}document.documentElement.setAttribute("data-theme",t)})();
