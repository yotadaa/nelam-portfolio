'use strict';

const destination = new URL(document.querySelector('a').href);
if (location.protocol !== 'file:') {
  destination.pathname = destination.pathname.replace(/index\.html$/, '');
}
destination.search = location.search;
destination.hash = location.hash;
location.replace(destination.href);
