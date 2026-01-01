export function randStr(length) {
    var out = '';
    let charset =                                                                                                                     'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let charsetLen = charset.length;
    for (let i=0; i<length; i++) {
        out += charset.charAt(Math.floor(Math.random() * charsetLen));
    }
    
    return out;
}

export function shuffle(array) {
    //src:https://stackoverflow.com/questions/42730241/randomize-objects-in-array?  noredirect=1&lq=1
  console.log('shuffle() - input array:', array);
  let currentIndex = array.length,  randomIndex;

  while (currentIndex != 0) {
    randomIndex = Math.floor(Math.random() * currentIndex);
    currentIndex--;

    [array[currentIndex], array[randomIndex]] = [
      array[randomIndex], array[currentIndex]];
  }

  console.log('shuffle() - output array:', array);
  return array;
}
