import { collectRssArticles } from './rssArticles';

const xml = '<rss version="2.0"><channel><item><title>News</title><link>https://example.com/news</link></item></channel></rss>';
console.log(collectRssArticles([{ id: 'example', xml }]));
