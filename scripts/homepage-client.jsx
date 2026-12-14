import { createRoot } from 'react-dom/client';
import Analytics from '../src/components/Analytics';
import { getAnalyticsAttribution } from '../src/utils/analytics-attribution';
import { trackEvent } from '../src/utils/analytics';

createRoot(document.getElementById('booking-root')).render(<Analytics />);
window.prepareInquiry = async data => {
    // Netlify's registered notification fields do not include service_interest.
    const interest = data.get('service_interest');
    if (interest && data.has('message')) {
        data.set('message', `Service requested: ${interest}\n\n${data.get('message')}`);
    }
    const a = await getAnalyticsAttribution();
    for (const [field,value] of Object.entries({
        'ga-client-id':a.clientId, 'ga-session-id':a.sessionId, 'ga-traffic-type':a.trafficType,
        'ga-source':a.source,'ga-medium':a.medium,'ga-campaign':a.campaign,'ga-landing-page':a.landingPage
    })) if (value) data.set(field,value);
};
window.inquiryOutcome = (ok,interest) => {
    if (ok) trackEvent('contact_form_submit',{form_name:'contact-form',service_interest:interest});
    else trackEvent('contact_form_error',{form_name:'contact-form',error_type:'submission_failed'});
};
for (const form of document.forms) {
    form.addEventListener('focusin',()=>trackEvent('form_start',{form_name:'contact-form',form_type:'contact'}),{once:true});
}
function followOldLink() {
    const anchors = new Map([['#services','packages'],['#services-projects','packages'],['#about','clients'],['#why','approach'],['#main','top'],['#contact-form','contact']]);
    const target = document.getElementById(anchors.get(location.hash) || '');
    if (target) (target.offsetHeight ? target : document.getElementById('packages')).scrollIntoView({behavior:'instant'});
}
window.addEventListener('hashchange', followOldLink);
document.fonts.ready.then(followOldLink);
